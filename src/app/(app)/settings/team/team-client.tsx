"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { authClient } from "@/auth/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const roles = ["member", "admin", "owner"] as const;
type Role = (typeof roles)[number];

function useAction() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  async function run(fn: () => Promise<{ error: { message?: string } | null }>, success: string) {
    setPending(true);
    const { error } = await fn();
    setPending(false);
    if (error) return toast.error(error.message ?? "Something went wrong");
    toast.success(success);
    router.refresh();
  }
  return { pending, run };
}

export function TeamNameForm({ teamId, name, canEdit }: { teamId: string; name: string; canEdit: boolean }) {
  const { pending, run } = useAction();
  return (
    <form
      className="flex max-w-md gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const value = String(new FormData(e.currentTarget).get("name"));
        run(() => authClient.organization.update({ organizationId: teamId, data: { name: value } }), "Team renamed");
      }}
    >
      <Input name="name" defaultValue={name} disabled={!canEdit} required />
      {canEdit && <Button disabled={pending}>Save</Button>}
    </form>
  );
}

export function InviteForm({ teamId }: { teamId: string }) {
  const { pending, run } = useAction();
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const data = new FormData(form);
        run(
          () =>
            authClient.organization.inviteMember({
              organizationId: teamId,
              email: String(data.get("email")),
              role: data.get("role") as Role,
            }),
          "Invitation sent",
        ).then(() => form.reset());
      }}
    >
      <div className="space-y-2">
        <Label htmlFor="invite-email">Email</Label>
        <Input id="invite-email" name="email" type="email" placeholder="teammate@example.com" required className="w-64" />
      </div>
      <select name="role" defaultValue="member" className="bg-background h-8 rounded-lg border px-2 text-sm">
        <option value="member">Member</option>
        <option value="admin">Admin</option>
      </select>
      <Button disabled={pending}>Invite</Button>
    </form>
  );
}

export function MemberActions({
  teamId,
  memberId,
  role,
  canManage,
  isSelf,
}: {
  teamId: string;
  memberId: string;
  role: string;
  canManage: boolean;
  isSelf: boolean;
}) {
  const { pending, run } = useAction();
  if (isSelf) {
    return (
      <Button
        variant="ghost"
        size="sm"
        disabled={pending}
        onClick={() => run(() => authClient.organization.leave({ organizationId: teamId }), "You left the team")}
      >
        Leave
      </Button>
    );
  }
  if (!canManage) return <span className="text-muted-foreground text-sm capitalize">{role}</span>;
  return (
    <div className="flex items-center justify-end gap-2">
      <select
        defaultValue={role}
        disabled={pending}
        className="bg-background h-7 rounded-md border px-1 text-sm"
        onChange={(e) =>
          run(
            () => authClient.organization.updateMemberRole({ organizationId: teamId, memberId, role: e.target.value as Role }),
            "Role updated",
          )
        }
      >
        {roles.map((r) => (
          <option key={r} value={r}>
            {r}
          </option>
        ))}
      </select>
      <Button
        variant="ghost"
        size="sm"
        disabled={pending}
        onClick={() =>
          run(() => authClient.organization.removeMember({ organizationId: teamId, memberIdOrEmail: memberId }), "Member removed")
        }
      >
        Remove
      </Button>
    </div>
  );
}

export function CancelInvitation({ invitationId }: { invitationId: string }) {
  const { pending, run } = useAction();
  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={pending}
      onClick={() => run(() => authClient.organization.cancelInvitation({ invitationId }), "Invitation cancelled")}
    >
      Cancel
    </Button>
  );
}
