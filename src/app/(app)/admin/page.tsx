import type { Metadata } from "next";
import { count, eq, gte } from "drizzle-orm";
import { db } from "@/db";
import { failedJob, organization, subscription, user } from "@/db/schema";
import { env } from "@/env";
import { requireAdmin } from "@/auth/session";
import { cache } from "@/kit/cache";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = { title: "Admin" };

export default async function AdminOverview() {
  await requireAdmin();
  // cache.remember: computed at most once per minute.
  const stats = await cache.remember("admin:stats", 60, loadStats);

  const cards = [
    { label: "Users", value: stats.users },
    { label: "New this week", value: stats.newUsers },
    { label: "Teams", value: stats.teams },
    { label: "Paying teams", value: stats.paying },
    { label: "Failed jobs", value: stats.failed },
  ];
  const drivers = [
    ["Queue", env.QUEUE_DRIVER],
    ["Cache", env.CACHE_DRIVER],
    ["Mail", env.MAIL_DRIVER],
    ["Storage", env.STORAGE_DRIVER],
    ["Billing", env.STRIPE_SECRET_KEY ? env.BILLING_DRIVER : "disabled"],
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {cards.map((c) => (
          <Card key={c.label}>
            <CardHeader>
              <CardDescription>{c.label}</CardDescription>
              <CardTitle className="text-2xl">{c.value}</CardTitle>
            </CardHeader>
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Drivers</CardTitle>
          <CardDescription>
            {drivers.map(([k, v]) => (
              <span key={k} className="mr-4 inline-block">
                {k}: <code>{v}</code>
              </span>
            ))}
          </CardDescription>
        </CardHeader>
      </Card>
    </div>
  );
}

async function loadStats() {
  const weekAgo = new Date(Date.now() - 7 * 86400_000);
  const [[users], [newUsers], [teams], [paying], [failed]] = await Promise.all([
    db.select({ n: count() }).from(user),
    db.select({ n: count() }).from(user).where(gte(user.createdAt, weekAgo)),
    db.select({ n: count() }).from(organization),
    db.select({ n: count() }).from(subscription).where(eq(subscription.status, "active")),
    db.select({ n: count() }).from(failedJob),
  ]);
  return { users: users.n, newUsers: newUsers.n, teams: teams.n, paying: paying.n, failed: failed.n };
}
