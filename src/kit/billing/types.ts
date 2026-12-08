import type { Interval, PlanId } from "@/config/plans";

export type CheckoutInput = {
  organizationId: string;
  customerId?: string | null;
  email: string;
  planId: PlanId;
  interval: Interval;
  successUrl: string;
  cancelUrl: string;
};

/** Provider-agnostic subscription state, written to the `subscription` table. */
export type SubscriptionSync = {
  organizationId: string;
  customerId: string;
  subscriptionId: string | null;
  priceId: string | null;
  status: string;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
};

export interface BillingProvider {
  name: string;
  createCheckout(input: CheckoutInput): Promise<{ url: string; customerId: string }>;
  createPortal(input: { customerId: string; returnUrl: string }): Promise<{ url: string }>;
  /** Verify + parse a webhook. Returns a sync payload when the subscription changed. */
  parseWebhook(request: Request): Promise<SubscriptionSync | null>;
}
