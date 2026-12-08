"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { authClient } from "@/auth/client";
import { Button } from "@/components/ui/button";

export function AcceptInvitation({ id }: { id: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  async function respond(accept: boolean) {
    setPending(true);
    const { error } = accept
      ? await authClient.organization.acceptInvitation({ invitationId: id })
      : await authClient.organization.rejectInvitation({ invitationId: id });
    setPending(false);
    if (error) return toast.error(error.message ?? "Could not respond to invitation");
    if (accept) {
      toast.success("Welcome to the team!");
    }
    router.push("/dashboard");
    router.refresh();
  }
  return (
    <div className="flex gap-2">
      <Button disabled={pending} onClick={() => respond(true)}>
        Accept invitation
      </Button>
      <Button variant="ghost" disabled={pending} onClick={() => respond(false)}>
        Decline
      </Button>
    </div>
  );
}
