import type { Metadata } from "next";
import { and, count, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { activityLog, file, member, notification, user as userTable } from "@/db/schema";
import { requireTeam } from "@/auth/session";
import { billing } from "@/kit/billing";
import { PageHeader } from "@/components/app/page-header";
import { OnlineMembers } from "@/components/realtime/online-members";
import { realtime } from "@/kit/realtime";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DemoActions } from "./demo-actions";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const { user, team, role } = await requireTeam();

  const [[members], [files], [unread], plan, activity] = await Promise.all([
    db.select({ n: count() }).from(member).where(eq(member.organizationId, team.id)),
    db.select({ n: count() }).from(file).where(eq(file.organizationId, team.id)),
    db
      .select({ n: count() })
      .from(notification)
      .where(and(eq(notification.userId, user.id), isNull(notification.readAt))),
    billing.plan(team.id),
    db
      .select({ id: activityLog.id, action: activityLog.action, createdAt: activityLog.createdAt, actor: userTable.name })
      .from(activityLog)
      .leftJoin(userTable, eq(activityLog.actorId, userTable.id))
      .where(eq(activityLog.organizationId, team.id))
      .orderBy(desc(activityLog.createdAt))
      .limit(8),
  ]);

  const stats = [
    { label: "Plan", value: plan.name },
    { label: "Members", value: members.n },
    { label: "Files", value: files.n },
    { label: "Unread notifications", value: unread.n },
  ];

  return (
    <>
      <PageHeader title={`Hi, ${user.name.split(" ")[0]} 👋`} description={`${team.name} · you are ${role}`}>
        <OnlineMembers channel={realtime.teamPresence(team.id)} />
      </PageHeader>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label}>
            <CardHeader>
              <CardDescription>{s.label}</CardDescription>
              <CardTitle className="text-2xl">{s.value}</CardTitle>
            </CardHeader>
          </Card>
        ))}
      </div>
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Try the batteries</CardTitle>
            <CardDescription>
              These buttons use notifications, queues, rate limiting and the audit log. Sent mail shows up in Mailpit.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <DemoActions />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Recent team activity</CardTitle>
          </CardHeader>
          <CardContent>
            {activity.length === 0 ? (
              <p className="text-muted-foreground text-sm">No activity yet.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {activity.map((a) => (
                  <li key={a.id} className="flex justify-between gap-4">
                    <span>
                      <span className="font-medium">{a.actor ?? "System"}</span>{" "}
                      <code className="text-muted-foreground text-xs">{a.action}</code>
                    </span>
                    <time className="text-muted-foreground shrink-0 text-xs">{a.createdAt.toLocaleString()}</time>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
