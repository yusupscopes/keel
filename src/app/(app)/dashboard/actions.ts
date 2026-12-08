"use server";

import { revalidatePath } from "next/cache";
import { requireTeam } from "@/auth/session";
import { notify } from "@/kit/notifications";
import { audit } from "@/kit/audit";
import { rateLimit } from "@/kit/rate-limit";
import { sendWelcomeEmail } from "@/jobs";
import { welcomeNotification } from "@/notifications";

/** Demo: shows notifications, queues, rate limiting and audit log working together. */
export async function sendDemoNotification() {
  const { user, team } = await requireTeam();
  const { success } = await rateLimit(`demo:${user.id}`, { max: 5, windowSeconds: 60 });
  if (!success) return { error: "Slow down — max 5 per minute." };
  await notify(user, welcomeNotification, undefined);
  await audit.log("demo.notification_sent", { actorId: user.id, organizationId: team.id });
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function dispatchDemoJob() {
  const { user, team } = await requireTeam();
  const { success } = await rateLimit(`demo-job:${user.id}`, { max: 3, windowSeconds: 60 });
  if (!success) return { error: "Slow down — max 3 per minute." };
  await sendWelcomeEmail.dispatch({ email: user.email, name: user.name });
  await audit.log("demo.job_dispatched", { actorId: user.id, organizationId: team.id, metadata: { job: "send-welcome-email" } });
  revalidatePath("/dashboard");
  return { ok: true };
}
