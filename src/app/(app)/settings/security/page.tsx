import type { Metadata } from "next";
import { headers } from "next/headers";
import { auth } from "@/auth/server";
import { getSession } from "@/auth/session";
import { SubmitButton } from "@/components/app/submit-button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { revokeOtherSessions } from "./actions";
import { PasswordForm } from "./password-form";

export const metadata: Metadata = { title: "Security" };

export default async function SecurityPage() {
  const current = await getSession();
  const sessions = await auth.api.listSessions({ headers: await headers() });
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Password</CardTitle>
          <CardDescription>Use at least 8 characters.</CardDescription>
        </CardHeader>
        <CardContent>
          <PasswordForm />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Active sessions</CardTitle>
          <CardDescription>Devices currently signed in to your account.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <ul className="divide-y text-sm">
            {sessions.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-4 py-2">
                <div className="min-w-0">
                  <p className="truncate">{s.userAgent ?? "Unknown device"}</p>
                  <p className="text-muted-foreground text-xs">
                    {s.ipAddress ?? "unknown IP"} · since {new Date(s.createdAt).toLocaleString()}
                  </p>
                </div>
                {s.id === current?.session.id && <Badge variant="secondary">This device</Badge>}
              </li>
            ))}
          </ul>
          {sessions.length > 1 && (
            <form action={revokeOtherSessions}>
              <SubmitButton variant="outline">Sign out other sessions</SubmitButton>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
