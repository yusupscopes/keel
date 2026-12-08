"use client";

import { useRouter } from "next/navigation";
import { LogOutIcon, ShieldIcon, UserIcon } from "lucide-react";
import { authClient, signOut } from "@/auth/client";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function UserMenu({
  user,
  impersonating,
}: {
  user: { name: string; email: string; image?: string | null; role?: string | null };
  impersonating: boolean;
}) {
  const router = useRouter();
  const initials = user.name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="rounded-full" aria-label="Account menu">
        <Avatar className="size-8">
          {user.image && <AvatarImage src={user.image} alt={user.name} />}
          <AvatarFallback>{initials}</AvatarFallback>
        </Avatar>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>
            <div className="text-foreground truncate text-sm font-medium">{user.name}</div>
            <div className="truncate text-xs font-normal">{user.email}</div>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => router.push("/settings/profile")}>
          <UserIcon className="size-4" /> Profile
        </DropdownMenuItem>
        {user.role === "admin" && (
          <DropdownMenuItem onClick={() => router.push("/admin")}>
            <ShieldIcon className="size-4" /> Admin
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        {impersonating ? (
          <DropdownMenuItem
            onClick={async () => {
              await authClient.admin.stopImpersonating();
              router.push("/admin/users");
              router.refresh();
            }}
          >
            <LogOutIcon className="size-4" /> Stop impersonating
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem
            onClick={async () => {
              await signOut();
              router.push("/");
              router.refresh();
            }}
          >
            <LogOutIcon className="size-4" /> Sign out
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
