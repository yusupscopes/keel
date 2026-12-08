"use client";

import { useRouter } from "next/navigation";
import { CheckIcon, ChevronsUpDownIcon, PlusIcon } from "lucide-react";
import { toast } from "sonner";
import { authClient } from "@/auth/client";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function TeamSwitcher({
  teams,
  activeId,
}: {
  teams: { id: string; name: string }[];
  activeId: string | null;
}) {
  const router = useRouter();
  const active = teams.find((t) => t.id === activeId) ?? teams[0];

  async function switchTo(id: string) {
    const { error } = await authClient.organization.setActive({ organizationId: id });
    if (error) return toast.error(error.message);
    router.refresh();
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="hover:bg-muted flex w-full items-center justify-between rounded-md border px-2 py-1.5 text-left text-sm">
        <span className="truncate font-medium">{active?.name ?? "Select team"}</span>
        <ChevronsUpDownIcon className="text-muted-foreground size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        {teams.map((t) => (
          <DropdownMenuItem key={t.id} onClick={() => switchTo(t.id)}>
            <span className="flex-1 truncate">{t.name}</span>
            {t.id === active?.id && <CheckIcon className="size-4" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => router.push("/onboarding")}>
          <PlusIcon className="size-4" /> New team
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
