"use server";

import { redirect } from "next/navigation";
import { authorize, requireTeam } from "@/auth/session";
import { billing } from "@/kit/billing";
import type { Interval, PlanId } from "@/config/plans";

export async function checkout(planId: PlanId, interval: Interval) {
  const { user, team } = await requireTeam();
  await authorize({ billing: ["manage"] });
  const { url } = await billing.checkout({ organizationId: team.id, email: user.email, planId, interval });
  redirect(url);
}

export async function openPortal() {
  const { team } = await requireTeam();
  await authorize({ billing: ["manage"] });
  const { url } = await billing.portal(team.id);
  redirect(url);
}
