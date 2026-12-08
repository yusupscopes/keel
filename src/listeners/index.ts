import { and, eq } from "drizzle-orm";
import { listen } from "@/kit/events";
import { audit } from "@/kit/audit";
import { notify } from "@/kit/notifications";
import { db } from "@/db";
import { member, user } from "@/db/schema";
import { getPlanById } from "@/config/plans";
import { fileUploaded, subscriptionUpdated, userRegistered } from "@/events";
import { sendWelcomeEmail } from "@/jobs";
import { subscriptionChanged, welcomeNotification } from "@/notifications";

/**
 * Wire events to listeners. Pass `{ queue: true, name }` to run a listener
 * in the background worker instead of inline.
 */

listen(userRegistered, async function sendWelcome({ email, name }) {
  await sendWelcomeEmail.dispatch({ email, name });
});

listen(userRegistered, async function welcomeInApp({ userId, email, name }) {
  await notify({ id: userId, email, name }, welcomeNotification, undefined);
});

listen(userRegistered, async function auditRegistration({ userId }) {
  await audit.log("user.registered", { actorId: userId, subject: { type: "user", id: userId } });
});

listen(subscriptionUpdated, async function notifyOwners({ organizationId, planId, status }) {
  const owners = await db
    .select({ id: user.id, email: user.email, name: user.name })
    .from(member)
    .innerJoin(user, eq(member.userId, user.id))
    .where(and(eq(member.organizationId, organizationId), eq(member.role, "owner")));
  await notify(owners, subscriptionChanged, { planName: getPlanById(planId).name, status });
  await audit.log("billing.subscription_updated", { organizationId, metadata: { planId, status } });
});

listen(fileUploaded, async function auditUpload({ fileId, userId, organizationId }) {
  await audit.log("file.uploaded", { actorId: userId, organizationId, subject: { type: "file", id: fileId } });
});
