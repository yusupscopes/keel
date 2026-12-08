"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { dispatchDemoJob, sendDemoNotification } from "./actions";

export function DemoActions() {
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ ok?: boolean; error?: string }>, ok: string) =>
    start(async () => {
      const res = await fn();
      if (res.error) toast.error(res.error);
      else toast.success(ok);
    });
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" disabled={pending} onClick={() => run(sendDemoNotification, "Notification sent: check the bell")}>
        Send a notification
      </Button>
      <Button variant="outline" disabled={pending} onClick={() => run(dispatchDemoJob, "Job dispatched: check Mailpit")}>
        Dispatch a queued job
      </Button>
    </div>
  );
}
