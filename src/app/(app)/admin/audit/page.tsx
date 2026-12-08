import type { Metadata } from "next";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { activityLog, organization, user } from "@/db/schema";
import { requireAdmin } from "@/auth/session";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata: Metadata = { title: "Audit log · Admin" };

export default async function AuditPage() {
  await requireAdmin();
  const rows = await db
    .select({
      id: activityLog.id,
      action: activityLog.action,
      createdAt: activityLog.createdAt,
      actor: user.email,
      team: organization.name,
      subjectType: activityLog.subjectType,
      subjectId: activityLog.subjectId,
      metadata: activityLog.metadata,
    })
    .from(activityLog)
    .leftJoin(user, eq(activityLog.actorId, user.id))
    .leftJoin(organization, eq(activityLog.organizationId, organization.id))
    .orderBy(desc(activityLog.createdAt))
    .limit(200);

  return (
    <Card className="p-0">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>When</TableHead>
            <TableHead>Action</TableHead>
            <TableHead>Actor</TableHead>
            <TableHead>Team</TableHead>
            <TableHead>Subject</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.id}>
              <TableCell className="text-muted-foreground text-xs whitespace-nowrap">{r.createdAt.toLocaleString()}</TableCell>
              <TableCell>
                <code className="text-xs">{r.action}</code>
              </TableCell>
              <TableCell className="text-sm">{r.actor ?? "system"}</TableCell>
              <TableCell className="text-sm">{r.team ?? "—"}</TableCell>
              <TableCell className="text-muted-foreground text-xs">
                {r.subjectType ? `${r.subjectType}:${r.subjectId?.slice(0, 8)}` : ""}
                {r.metadata ? ` ${JSON.stringify(r.metadata)}` : ""}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}
