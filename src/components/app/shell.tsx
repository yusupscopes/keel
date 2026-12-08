import { Suspense } from "react";
import Link from "next/link";
import { and, count, eq, isNull } from "drizzle-orm";
import { BellIcon } from "lucide-react";
import { db } from "@/db";
import { member, notification, organization } from "@/db/schema";
import { getSession } from "@/auth/session";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Skeleton } from "@/components/ui/skeleton";
import { AdminNav, MobileNav, SidebarNav } from "./nav";
import { TeamSwitcher } from "./team-switcher";
import { UserMenu } from "./user-menu";

/** Dashboard chrome. Session-dependent parts stream in behind Suspense. */
export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-1">
      <aside className="bg-muted/30 hidden w-60 shrink-0 flex-col gap-4 border-r p-4 md:flex">
        <Logo href="/dashboard" />
        <Suspense fallback={<Skeleton className="h-8 w-full" />}>
          <Teams />
        </Suspense>
        <nav className="flex flex-col gap-4">
          <SidebarNav />
          <Suspense>
            <AdminLink />
          </Suspense>
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between gap-2 border-b px-4 md:justify-end">
          <div className="md:hidden">
            <Logo href="/dashboard" />
          </div>
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <Suspense fallback={<Skeleton className="size-8 rounded-full" />}>
              <Bell />
              <User />
            </Suspense>
          </div>
        </header>
        <nav className="flex gap-1 overflow-x-auto border-b px-2 py-1 md:hidden">
          <MobileNav />
        </nav>
        <main className="flex-1 p-4 md:p-8">{children}</main>
      </div>
    </div>
  );
}

async function Teams() {
  const session = await getSession();
  if (!session) return null;
  const teams = await db
    .select({ id: organization.id, name: organization.name })
    .from(member)
    .innerJoin(organization, eq(member.organizationId, organization.id))
    .where(eq(member.userId, session.user.id));
  return <TeamSwitcher teams={teams} activeId={session.session.activeOrganizationId ?? null} />;
}

async function AdminLink() {
  const session = await getSession();
  if (session?.user.role !== "admin") return null;
  return <AdminNav />;
}

async function Bell() {
  const session = await getSession();
  if (!session) return null;
  const [{ unread }] = await db
    .select({ unread: count() })
    .from(notification)
    .where(and(eq(notification.userId, session.user.id), isNull(notification.readAt)));
  return (
    <Link href="/notifications" className="hover:bg-muted relative grid size-8 place-items-center rounded-md" aria-label="Notifications">
      <BellIcon className="size-4" />
      {unread > 0 && (
        <span className="bg-primary text-primary-foreground absolute top-0.5 right-0.5 grid min-w-4 place-items-center rounded-full px-1 text-[10px]">
          {unread > 9 ? "9+" : unread}
        </span>
      )}
    </Link>
  );
}

async function User() {
  const session = await getSession();
  if (!session) return null;
  return <UserMenu user={session.user} impersonating={Boolean(session.session.impersonatedBy)} />;
}
