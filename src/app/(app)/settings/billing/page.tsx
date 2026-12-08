import type { Metadata } from "next";
import { can, requireTeam } from "@/auth/session";
import { billing } from "@/kit/billing";
import { plans } from "@/config/plans";
import { SubmitButton } from "@/components/app/submit-button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { checkout, openPortal } from "./actions";

export const metadata: Metadata = { title: "Billing" };

export default async function BillingPage() {
  const { team } = await requireTeam();
  const [plan, sub, canManage] = await Promise.all([
    billing.plan(team.id),
    billing.subscription(team.id),
    can({ billing: ["manage"] }),
  ]);

  return (
    <div className="space-y-6">
      {!billing.enabled() && (
        <Alert>
          <AlertTitle>Billing is not configured</AlertTitle>
          <AlertDescription>
            Set STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET and the STRIPE_PRICE_* variables in .env to turn on checkout.
          </AlertDescription>
        </Alert>
      )}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            Current plan: {plan.name}
            {sub?.status && sub.status !== "inactive" && <Badge variant="secondary">{sub.status}</Badge>}
          </CardTitle>
          <CardDescription>
            {sub?.currentPeriodEnd
              ? `${sub.cancelAtPeriodEnd ? "Ends" : "Renews"} on ${sub.currentPeriodEnd.toLocaleDateString()}`
              : "You are on the free plan."}
          </CardDescription>
        </CardHeader>
        {canManage && sub?.subscriptionId && billing.enabled() && (
          <CardContent>
            <form action={openPortal}>
              <SubmitButton variant="outline">Manage subscription</SubmitButton>
            </form>
          </CardContent>
        )}
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {plans
          .filter((p) => p.id !== "free")
          .map((p) => (
            <Card key={p.id}>
              <CardHeader>
                <CardTitle>{p.name}</CardTitle>
                <CardDescription>{p.description}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <ul className="text-muted-foreground list-inside list-disc text-sm">
                  {p.features.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
                {canManage && billing.enabled() && plan.id !== p.id && (
                  <div className="flex gap-2">
                    <form action={checkout.bind(null, p.id, "monthly")}>
                      <SubmitButton>${p.price.monthly}/mo</SubmitButton>
                    </form>
                    <form action={checkout.bind(null, p.id, "yearly")}>
                      <SubmitButton variant="outline">${p.price.yearly}/yr</SubmitButton>
                    </form>
                  </div>
                )}
                {!canManage && <p className="text-muted-foreground text-xs">Only team owners can change the plan.</p>}
              </CardContent>
            </Card>
          ))}
      </div>
    </div>
  );
}
