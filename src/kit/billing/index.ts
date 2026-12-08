import { eq } from "drizzle-orm";
import { env } from "@/env";
import { db } from "@/db";
import { subscription } from "@/db/schema";
import { getPlanById, getPlanByPriceId, type Interval, type PlanId } from "@/config/plans";
import type { BillingProvider, SubscriptionSync } from "./types";

export type { BillingProvider, SubscriptionSync } from "./types";

/**
 * Billing facade (Laravel Cashier-style), provider chosen by BILLING_DRIVER.
 * Subscriptions belong to a team (organization).
 *
 *   const { url } = await billing.checkout({ organizationId, email, planId: "pro", interval: "monthly" })
 *   const plan = await billing.plan(organizationId)   // → Plan
 *   if (await billing.subscribed(organizationId)) { ... }
 */
const g = globalThis as unknown as { __kitBilling?: BillingProvider };

async function provider(): Promise<BillingProvider> {
  if (!g.__kitBilling) {
    switch (env.BILLING_DRIVER) {
      case "stripe":
        g.__kitBilling = (await import("./stripe")).stripeProvider();
        break;
    }
  }
  return g.__kitBilling!;
}

const ACTIVE = ["active", "trialing", "past_due"];

export const billing = {
  enabled: () => Boolean(env.STRIPE_SECRET_KEY),

  async subscription(organizationId: string) {
    return db.query.subscription.findFirst({ where: eq(subscription.organizationId, organizationId) });
  },

  async subscribed(organizationId: string) {
    const sub = await billing.subscription(organizationId);
    return Boolean(sub && ACTIVE.includes(sub.status));
  },

  /** The team's current plan (falls back to the free plan). */
  async plan(organizationId: string) {
    const sub = await billing.subscription(organizationId);
    return sub && ACTIVE.includes(sub.status) ? getPlanById(sub.planId) : getPlanById("free");
  },

  async checkout(input: { organizationId: string; email: string; planId: PlanId; interval: Interval }) {
    const sub = await billing.subscription(input.organizationId);
    const { url, customerId } = await (
      await provider()
    ).createCheckout({
      ...input,
      customerId: sub?.customerId,
      successUrl: `${env.APP_URL}/settings/billing?success=1`,
      cancelUrl: `${env.APP_URL}/settings/billing`,
    });
    if (!sub) {
      await db
        .insert(subscription)
        .values({ organizationId: input.organizationId, customerId, provider: (await provider()).name })
        .onConflictDoNothing();
    }
    return { url };
  },

  async portal(organizationId: string) {
    const sub = await billing.subscription(organizationId);
    if (!sub) throw new Error("This team has no billing account yet");
    return (await provider()).createPortal({
      customerId: sub.customerId,
      returnUrl: `${env.APP_URL}/settings/billing`,
    });
  },

  /** Handle a provider webhook request and sync the subscription table. */
  async handleWebhook(request: Request) {
    const sync = await (await provider()).parseWebhook(request);
    if (sync) await billing.sync(sync);
    return sync;
  },

  async sync(s: SubscriptionSync) {
    const planId = getPlanByPriceId(s.priceId)?.id ?? "free";
    const values = {
      organizationId: s.organizationId,
      customerId: s.customerId,
      subscriptionId: s.subscriptionId,
      priceId: s.priceId,
      planId,
      status: s.status,
      currentPeriodEnd: s.currentPeriodEnd,
      cancelAtPeriodEnd: s.cancelAtPeriodEnd,
      provider: (await provider()).name,
    };
    await db
      .insert(subscription)
      .values(values)
      .onConflictDoUpdate({ target: subscription.organizationId, set: values });

    const { subscriptionUpdated } = await import("@/events");
    await subscriptionUpdated.emit({ organizationId: s.organizationId, planId, status: s.status });
  },

  /** Swap provider (tests or a custom provider like Lemon Squeezy / Polar). */
  use(custom: BillingProvider) {
    g.__kitBilling = custom;
  },
};
