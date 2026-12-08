import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { invitation, organization } from "@/db/schema";
import { requireUser } from "@/auth/session";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AcceptInvitation } from "./accept";

export default async function AcceptInvitationPage({ params }: PageProps<"/accept-invitation/[id]">) {
  const { id } = await params;
  const user = await requireUser();
  const [row] = await db
    .select({ email: invitation.email, role: invitation.role, status: invitation.status, team: organization.name })
    .from(invitation)
    .innerJoin(organization, eq(invitation.organizationId, organization.id))
    .where(eq(invitation.id, id));
  if (!row) notFound();

  return (
    <Card className="mx-auto mt-12 max-w-md">
      <CardHeader>
        <CardTitle>Join {row.team}</CardTitle>
        <CardDescription>You were invited as {row.role ?? "member"}.</CardDescription>
      </CardHeader>
      <CardContent>
        {row.status !== "pending" ? (
          <p className="text-sm">This invitation has already been {row.status}.</p>
        ) : row.email.toLowerCase() !== user.email.toLowerCase() ? (
          <p className="text-sm">
            This invitation was sent to <strong>{row.email}</strong>, but you are signed in as {user.email}.
          </p>
        ) : (
          <AcceptInvitation id={id} />
        )}
      </CardContent>
    </Card>
  );
}
