import type { Metadata } from "next";
import { desc, ilike, or } from "drizzle-orm";
import { db } from "@/db";
import { user } from "@/db/schema";
import { requireAdmin } from "@/auth/session";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { UserActions } from "./user-actions";

export const metadata: Metadata = { title: "Users · Admin" };

export default async function AdminUsers({ searchParams }: PageProps<"/admin/users">) {
  const me = await requireAdmin();
  const q = (await searchParams).q;
  const search = typeof q === "string" && q ? `%${q}%` : null;
  const users = await db
    .select()
    .from(user)
    .where(search ? or(ilike(user.email, search), ilike(user.name, search)) : undefined)
    .orderBy(desc(user.createdAt))
    .limit(100);

  return (
    <div className="space-y-4">
      <form>
        <Input name="q" defaultValue={typeof q === "string" ? q : ""} placeholder="Search by name or email…" className="max-w-sm" />
      </form>
      <Card className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>User</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Joined</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((u) => (
              <TableRow key={u.id}>
                <TableCell>
                  <div className="font-medium">{u.name}</div>
                  <div className="text-muted-foreground text-xs">{u.email}</div>
                </TableCell>
                <TableCell>
                  <Badge variant={u.role === "admin" ? "default" : "secondary"}>{u.role ?? "user"}</Badge>
                </TableCell>
                <TableCell>
                  {u.banned ? <Badge variant="destructive">banned</Badge> : u.emailVerified ? "verified" : "unverified"}
                </TableCell>
                <TableCell className="text-muted-foreground">{u.createdAt.toLocaleDateString()}</TableCell>
                <TableCell className="text-right">
                  {u.id !== me.id && <UserActions userId={u.id} role={u.role} banned={Boolean(u.banned)} />}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
