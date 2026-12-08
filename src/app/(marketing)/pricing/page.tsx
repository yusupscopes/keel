import type { Metadata } from "next";
import { PricingTable } from "@/components/marketing/pricing-table";

export const metadata: Metadata = { title: "Pricing", description: "Simple, transparent pricing." };

export default function PricingPage() {
  return (
    <section className="mx-auto max-w-6xl px-4 py-24">
      <h1 className="text-center text-4xl font-bold tracking-tight">Pricing</h1>
      <p className="text-muted-foreground mt-3 mb-12 text-center">Start free. Upgrade when your team grows.</p>
      <PricingTable />
    </section>
  );
}
