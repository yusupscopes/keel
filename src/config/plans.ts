/**
 * Pricing plans. Shown on /pricing and enforced with `getPlan()`/`hasFeature()`.
 * Map each paid price to the Stripe Price ID in your .env.
 */
export type PlanId = "free" | "pro";
export type Interval = "monthly" | "yearly";

export type Plan = {
  id: PlanId;
  name: string;
  description: string;
  price: { monthly: number; yearly: number };
  priceIds?: Partial<Record<Interval, string | undefined>>;
  features: string[];
  limits: { members: number; storageMb: number; aiTokensPerMonth: number };
  highlighted?: boolean;
};

export const plans: Plan[] = [
  {
    id: "free",
    name: "Free",
    description: "For side projects and trying things out.",
    price: { monthly: 0, yearly: 0 },
    features: ["Up to 2 team members", "100 MB storage", "100K AI tokens / month", "Community support"],
    limits: { members: 2, storageMb: 100, aiTokensPerMonth: 100_000 },
  },
  {
    id: "pro",
    name: "Pro",
    description: "For growing teams that need more.",
    price: { monthly: 19, yearly: 190 },
    priceIds: {
      monthly: process.env.STRIPE_PRICE_PRO_MONTHLY,
      yearly: process.env.STRIPE_PRICE_PRO_YEARLY,
    },
    features: ["Unlimited team members", "10 GB storage", "5M AI tokens / month", "Priority email support", "Audit log"],
    limits: { members: Infinity, storageMb: 10_000, aiTokensPerMonth: 5_000_000 },
    highlighted: true,
  },
];

export function getPlanById(id: string | null | undefined): Plan {
  return plans.find((p) => p.id === id) ?? plans[0];
}

export function getPlanByPriceId(priceId: string | null | undefined): Plan | undefined {
  if (!priceId) return undefined;
  return plans.find((p) => Object.values(p.priceIds ?? {}).includes(priceId));
}
