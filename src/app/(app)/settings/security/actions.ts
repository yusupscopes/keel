"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth/server";
import { requireUser } from "@/auth/session";
import { audit } from "@/kit/audit";

export async function revokeOtherSessions() {
  const user = await requireUser();
  await auth.api.revokeOtherSessions({ headers: await headers() });
  await audit.log("user.sessions_revoked", { actorId: user.id });
  revalidatePath("/settings/security");
}
