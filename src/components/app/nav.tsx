"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BellIcon,
  CreditCardIcon,
  FolderIcon,
  LayoutDashboardIcon,
  ShieldIcon,
  SparklesIcon,
  UserIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

type Item = { href: string; label: string; icon: LucideIcon };

const appNav: { title?: string; items: Item[] }[] = [
  {
    items: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboardIcon },
      { href: "/chat", label: "Assistant", icon: SparklesIcon },
      { href: "/files", label: "Files", icon: FolderIcon },
      { href: "/notifications", label: "Notifications", icon: BellIcon },
    ],
  },
  {
    title: "Settings",
    items: [
      { href: "/settings/profile", label: "Profile", icon: UserIcon },
      { href: "/settings/team", label: "Team", icon: UsersIcon },
      { href: "/settings/billing", label: "Billing", icon: CreditCardIcon },
    ],
  },
];

const adminNavItem: Item = { href: "/admin", label: "Admin", icon: ShieldIcon };

function NavLinks({ items }: { items: Item[] }) {
  return <NavList items={items} pathname={usePathname()} />;
}

/** Pure list; `pathname` decides the active item ("" = none, used as Suspense fallback). */
function NavList({ items, pathname }: { items: Item[]; pathname: string }) {
  return (
    <>
      {items.map((item) => {
        const active = pathname === item.href || pathname.startsWith(item.href + "/");
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors",
              active ? "bg-muted text-foreground font-medium" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
            )}
          >
            <item.icon className="size-4" />
            {item.label}
          </Link>
        );
      })}
    </>
  );
}

/** Sidebar navigation groups. */
export function SidebarNav() {
  return (
    <Suspense fallback={<SidebarGroups static />}>
      <SidebarGroups />
    </Suspense>
  );
}

function SidebarGroups({ static: isStatic }: { static?: boolean }) {
  return (
    <>
      {appNav.map((group, i) => (
        <div key={i} className="flex flex-col gap-0.5">
          {group.title && <span className="text-muted-foreground px-2 pb-1 text-xs font-medium">{group.title}</span>}
          {isStatic ? <NavList items={group.items} pathname="" /> : <NavLinks items={group.items} />}
        </div>
      ))}
    </>
  );
}

export function AdminNav() {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-muted-foreground px-2 pb-1 text-xs font-medium">Admin</span>
      <Suspense fallback={<NavList items={[adminNavItem]} pathname="" />}>
        <NavLinks items={[adminNavItem]} />
      </Suspense>
    </div>
  );
}

export function MobileNav() {
  const items = appNav.flatMap((g) => g.items);
  return (
    <Suspense fallback={<NavList items={items} pathname="" />}>
      <NavLinks items={items} />
    </Suspense>
  );
}
