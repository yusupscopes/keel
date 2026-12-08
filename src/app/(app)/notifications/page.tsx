import type { Metadata } from "next";
import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { notification } from "@/db/schema";
import { requireUser } from "@/auth/session";
import { PageHeader } from "@/components/app/page-header";
import { SubmitButton } from "@/components/app/submit-button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { markAllRead, markRead } from "./actions";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const user = await requireUser();
  const items = await db
    .select()
    .from(notification)
    .where(eq(notification.userId, user.id))
    .orderBy(desc(notification.createdAt))
    .limit(50);

  return (
    <>
      <PageHeader title="Notifications">
        <form action={markAllRead}>
          <SubmitButton variant="outline" size="sm">
            Mark all as read
          </SubmitButton>
        </form>
      </PageHeader>
      <Card className="divide-y p-0">
        {items.length === 0 && <p className="text-muted-foreground p-6 text-sm">You&apos;re all caught up.</p>}
        {items.map((n) => (
          <div key={n.id} className={cn("flex items-start gap-4 p-4", !n.readAt && "bg-muted/40")}>
            <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.readAt ? "bg-transparent" : "bg-primary")} />
            <div className="min-w-0 flex-1">
              <p className="font-medium">{n.title}</p>
              {n.body && <p className="text-muted-foreground text-sm">{n.body}</p>}
              <div className="text-muted-foreground mt-1 flex gap-3 text-xs">
                <time>{n.createdAt.toLocaleString()}</time>
                {n.actionUrl && (
                  <Link href={n.actionUrl} className="hover:text-foreground underline">
                    Open
                  </Link>
                )}
              </div>
            </div>
            {!n.readAt && (
              <form action={markRead.bind(null, n.id)}>
                <SubmitButton variant="ghost" size="sm">
                  Mark read
                </SubmitButton>
              </form>
            )}
          </div>
        ))}
      </Card>
    </>
  );
}
