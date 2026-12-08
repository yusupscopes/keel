"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckIcon } from "lucide-react";
import { plans, type Interval } from "@/config/plans";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export function PricingTable() {
  const [interval, setInterval] = useState<Interval>("monthly");
  return (
    <div className="space-y-8">
      <div className="bg-muted mx-auto flex w-fit gap-1 rounded-lg p-1 text-sm">
        {(["monthly", "yearly"] as const).map((i) => (
          <button
            key={i}
            onClick={() => setInterval(i)}
            className={cn(
              "rounded-md px-3 py-1.5 capitalize transition",
              interval === i ? "bg-background shadow-sm" : "text-muted-foreground",
            )}
          >
            {i} {i === "yearly" && <span className="text-emerald-600">−2 months</span>}
          </button>
        ))}
      </div>
      <div className="mx-auto grid max-w-4xl gap-6 md:grid-cols-2">
        {plans.map((plan) => (
          <div
            key={plan.id}
            className={cn("bg-card flex flex-col rounded-xl border p-6", plan.highlighted && "border-primary ring-primary/20 ring-4")}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold">{plan.name}</h3>
              {plan.highlighted && <Badge>Popular</Badge>}
            </div>
            <p className="text-muted-foreground mt-1 text-sm">{plan.description}</p>
            <p className="mt-6 text-4xl font-bold">
              ${plan.price[interval]}
              <span className="text-muted-foreground text-base font-normal">/{interval === "monthly" ? "mo" : "yr"}</span>
            </p>
            <ul className="mt-6 flex-1 space-y-2 text-sm">
              {plan.features.map((f) => (
                <li key={f} className="flex gap-2">
                  <CheckIcon className="text-primary mt-0.5 size-4 shrink-0" /> {f}
                </li>
              ))}
            </ul>
            <Link
              href={plan.id === "free" ? "/sign-up" : `/sign-up?plan=${plan.id}&interval=${interval}`}
              className={cn(buttonVariants({ variant: plan.highlighted ? "default" : "outline", size: "lg" }), "mt-8 w-full")}
            >
              {plan.id === "free" ? "Start for free" : `Get ${plan.name}`}
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
}
