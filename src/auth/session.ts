import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { member, organization } from "@/db/schema";
import { auth } from "./server";
import type { statement, TeamRole } from "./permissions";

/**
 * Data-access helpers for Server Components, Server Actions and Route Handlers.
 * Always re-check auth close to the data — never trust the client.
 *
 *   const user = await requireUser()          // redirects to /sign-in
 *   const { team, role } = await requireTeam()
 *   await authorize({ billing: ["manage"] })  // throws if not allowed
 */

/** Current session or null. Deduplicated per request. */
export const getSession = cache(async () => {
  return auth.api.getSession({ headers: await headers() });
});

export async function requireUser() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  return session.user;
}

export const getActiveTeam = cache(async () => {
  const session = await getSession();
  if (!session) return null;
  const orgId = session.session.activeOrganizationId;

  const membership = await db
    .select({ team: organization, role: member.role })
    .from(member)
    .innerJoin(organization, eq(member.organizationId, organization.id))
    .where(
      orgId
        ? and(eq(member.userId, session.user.id), eq(member.organizationId, orgId))
        : eq(member.userId, session.user.id),
    )
    .limit(1);

  if (!membership[0]) return null;
  return { ...membership[0], role: membership[0].role as TeamRole };
});

export async function requireTeam() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  const active = await getActiveTeam();
  if (!active) redirect("/onboarding");
  return { user: session.user, session: session.session, ...active };
}

export async function requireAdmin() {
  const user = await requireUser();
  if (user.role !== "admin") redirect("/dashboard");
  return user;
}

type Permissions = { [K in keyof typeof statement]?: (typeof statement)[K][number][] };

/** Does the current user have these permissions in the active team? */
export async function can(permissions: Permissions) {
  const session = await getSession();
  if (!session?.session.activeOrganizationId) return false;
  const res = await auth.api.hasPermission({
    headers: await headers(),
    body: { permissions, organizationId: session.session.activeOrganizationId },
  });
  return res.success;
}

export class ForbiddenError extends Error {
  constructor(message = "You are not allowed to do that.") {
    super(message);
  }
}

/** Throw ForbiddenError unless the user has the permissions. */
export async function authorize(permissions: Permissions) {
  if (!(await can(permissions))) throw new ForbiddenError();
}
