import Stripe from "stripe";
import { env } from "@/env";
import { plans } from "@/config/plans";
import type { BillingProvider, SubscriptionSync } from "./types";

export function stripeProvider(): BillingProvider {
  if (!env.STRIPE_SECRET_KEY) throw new Error("STRIPE_SECRET_KEY is not set");
  const stripe = new Stripe(env.STRIPE_SECRET_KEY);

  async function toSync(sub: Stripe.Subscription): Promise<SubscriptionSync | null> {
    const organizationId = sub.metadata.organizationId;
    if (!organizationId) return null;
    const item = sub.items.data[0];
    return {
      organizationId,
      customerId: typeof sub.customer === "string" ? sub.customer : sub.customer.id,
      subscriptionId: sub.id,
      priceId: item?.price.id ?? null,
      status: sub.status,
      currentPeriodEnd: item?.current_period_end ? new Date(item.current_period_end * 1000) : null,
      cancelAtPeriodEnd: sub.cancel_at_period_end,
    };
  }

  return {
    name: "stripe",

    async createCheckout(input) {
      const plan = plans.find((p) => p.id === input.planId);
      const price = plan?.priceIds?.[input.interval];
      if (!price) throw new Error(`No Stripe price configured for ${input.planId}/${input.interval}`);

      const customerId =
        input.customerId ??
        (await stripe.customers.create({ email: input.email, metadata: { organizationId: input.organizationId } }))
          .id;

      const session = await stripe.checkout.sessions.create({
        mode: "subscription",
        customer: customerId,
        line_items: [{ price, quantity: 1 }],
        success_url: input.successUrl,
        cancel_url: input.cancelUrl,
        allow_promotion_codes: true,
        client_reference_id: input.organizationId,
        subscription_data: { metadata: { organizationId: input.organizationId } },
      });
      return { url: session.url!, customerId };
    },

    async createPortal({ customerId, returnUrl }) {
      const session = await stripe.billingPortal.sessions.create({ customer: customerId, return_url: returnUrl });
      return { url: session.url };
    },

    async parseWebhook(request) {
      if (!env.STRIPE_WEBHOOK_SECRET) throw new Error("STRIPE_WEBHOOK_SECRET is not set");
      const signature = request.headers.get("stripe-signature") ?? "";
      const event = await stripe.webhooks.constructEventAsync(
        await request.text(),
        signature,
        env.STRIPE_WEBHOOK_SECRET,
      );

      switch (event.type) {
        case "checkout.session.completed": {
          const session = event.data.object;
          if (!session.subscription) return null;
          const sub = await stripe.subscriptions.retrieve(
            typeof session.subscription === "string" ? session.subscription : session.subscription.id,
          );
          return toSync(sub);
        }
        case "customer.subscription.created":
        case "customer.subscription.updated":
        case "customer.subscription.deleted":
          return toSync(event.data.object);
        default:
          return null;
      }
    },
  };
}
