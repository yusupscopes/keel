import type { DBTransactionAdapter } from "@better-auth/core/db/adapter";

function slugify(input: string) {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "team"
  );
}

/**
 * Return the user's first team, creating a personal team if they have none.
 *
 * Runs through Better Auth's (transaction-aware) adapter so it works inside
 * the sign-up transaction, before the first session is created.
 */
export async function ensurePersonalTeam(adapter: DBTransactionAdapter, userId: string) {
  const existing = await adapter.findOne<{ organizationId: string }>({
    model: "member",
    where: [{ field: "userId", value: userId }],
  });
  if (existing) return existing.organizationId;

  const user = await adapter.findOne<{ name: string }>({ model: "user", where: [{ field: "id", value: userId }] });
  const name = user?.name ?? "My";
  const now = new Date();
  const org = await adapter.create<{ name: string; slug: string; createdAt: Date }, { id: string }>({
    model: "organization",
    data: {
      name: `${name.split(" ")[0] || "My"}'s Team`,
      slug: `${slugify(name)}-${crypto.randomUUID().slice(0, 6)}`,
      createdAt: now,
    },
  });
  await adapter.create({
    model: "member",
    data: { organizationId: org.id, userId, role: "owner", createdAt: now },
  });
  return org.id;
}
