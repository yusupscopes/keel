"use client";

import { useRouter } from "next/navigation";
import { MoreHorizontalIcon } from "lucide-react";
import { toast } from "sonner";
import { authClient } from "@/auth/client";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function UserActions({ userId, role, banned }: { userId: string; role: string | null; banned: boolean }) {
  const router = useRouter();
  async function run(fn: () => Promise<{ error: { message?: string } | null }>, ok: string, to?: string) {
    const { error } = await fn();
    if (error) return toast.error(error.message ?? "Failed");
    toast.success(ok);
    if (to) router.push(to);
    router.refresh();
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="hover:bg-muted rounded-md p-1" aria-label="User actions">
        <MoreHorizontalIcon className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => run(() => authClient.admin.impersonateUser({ userId }), "Impersonating", "/dashboard")}>
          Impersonate
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() =>
            run(
              () => authClient.admin.setRole({ userId, role: role === "admin" ? "user" : "admin" }),
              role === "admin" ? "Admin removed" : "Made admin",
            )
          }
        >
          {role === "admin" ? "Remove admin" : "Make admin"}
        </DropdownMenuItem>
        {banned ? (
          <DropdownMenuItem onClick={() => run(() => authClient.admin.unbanUser({ userId }), "User unbanned")}>
            Unban
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem
            variant="destructive"
            onClick={() => run(() => authClient.admin.banUser({ userId, banReason: "Banned by admin" }), "User banned")}
          >
            Ban
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
