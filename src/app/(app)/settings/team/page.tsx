import type { Metadata } from "next";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { invitation, member, user } from "@/db/schema";
import { can, requireTeam } from "@/auth/session";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CancelInvitation, InviteForm, MemberActions, TeamNameForm } from "./team-client";

export const metadata: Metadata = { title: "Team" };

export default async function TeamPage() {
  const { user: me, team } = await requireTeam();
  const [members, invitations, canEdit, canInvite, canManage] = await Promise.all([
    db
      .select({ id: member.id, role: member.role, userId: user.id, name: user.name, email: user.email, image: user.image })
      .from(member)
      .innerJoin(user, eq(member.userId, user.id))
      .where(eq(member.organizationId, team.id)),
    db
      .select()
      .from(invitation)
      .where(and(eq(invitation.organizationId, team.id), eq(invitation.status, "pending"))),
    can({ organization: ["update"] }),
    can({ invitation: ["create"] }),
    can({ member: ["update", "delete"] }),
  ]);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Team name</CardTitle>
        </CardHeader>
        <CardContent>
          <TeamNameForm teamId={team.id} name={team.name} canEdit={canEdit} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Members</CardTitle>
          <CardDescription>Owners and admins can invite people and change roles.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {canInvite && <InviteForm teamId={team.id} />}
          <ul className="divide-y">
            {members.map((m) => (
              <li key={m.id} className="flex items-center gap-3 py-3">
                <Avatar>
                  {m.image && <AvatarImage src={m.image} alt={m.name} />}
                  <AvatarFallback>{m.name.slice(0, 2).toUpperCase()}</AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {m.name} {m.userId === me.id && <span className="text-muted-foreground">(you)</span>}
                  </p>
                  <p className="text-muted-foreground truncate text-xs">{m.email}</p>
                </div>
                <Badge variant="secondary" className="capitalize">
                  {m.role}
                </Badge>
                <MemberActions
                  teamId={team.id}
                  memberId={m.id}
                  role={m.role}
                  canManage={canManage}
                  isSelf={m.userId === me.id}
                />
              </li>
            ))}
          </ul>
          {invitations.length > 0 && (
            <div>
              <h3 className="mb-2 text-sm font-medium">Pending invitations</h3>
              <ul className="divide-y text-sm">
                {invitations.map((i) => (
                  <li key={i.id} className="flex items-center justify-between py-2">
                    <span>
                      {i.email} <span className="text-muted-foreground">· {i.role}</span>
                    </span>
                    {canInvite && <CancelInvitation invitationId={i.id} />}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
