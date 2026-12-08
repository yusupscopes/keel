import { createAccessControl } from "better-auth/plugins/access";
import { defaultStatements, adminAc, memberAc, ownerAc } from "better-auth/plugins/organization/access";

/**
 * Team-level RBAC. Add your own resources/actions here, then grant them to
 * roles below. Check them on the server with `can()` from "@/auth/session".
 *
 *   await can({ project: ["create"] })
 */
export const statement = {
  ...defaultStatements,
  project: ["create", "update", "delete"],
  billing: ["view", "manage"],
} as const;

export const ac = createAccessControl(statement);

export const member = ac.newRole({
  ...memberAc.statements,
  project: ["create", "update"],
  billing: ["view"],
});

export const admin = ac.newRole({
  ...adminAc.statements,
  project: ["create", "update", "delete"],
  billing: ["view"],
});

export const owner = ac.newRole({
  ...ownerAc.statements,
  project: ["create", "update", "delete"],
  billing: ["view", "manage"],
});

export const roles = { owner, admin, member };
export type TeamRole = keyof typeof roles;
