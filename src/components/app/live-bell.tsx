"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { BellIcon } from "lucide-react";
import { toast } from "sonner";
import { useEvent, kitEvents } from "@/kit/realtime/client";
import type { BroadcastNotification } from "@/kit/notifications";

/** The header bell. Notifications sent with the "broadcast" channel appear without a reload. */
export function LiveBell({ channel, unread }: { channel: string; unread: number }) {
  const router = useRouter();
  useEvent<BroadcastNotification>(channel, kitEvents.notification, (n) => {
    toast(n.title ?? "New notification", { description: n.body });
    router.refresh(); // re-reads the unread count (and the list, on /notifications)
  });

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
