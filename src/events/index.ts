import { defineEvent } from "@/kit/events";
import { realtime } from "@/kit/realtime";

/**
 * Domain events. Emit with `await userRegistered.emit({...})`,
 * react to them in src/listeners/index.ts.
 */
export const userRegistered = defineEvent<{ userId: string; email: string; name: string }>("user.registered");

export const subscriptionUpdated = defineEvent<{ organizationId: string; planId: string; status: string }>(
  "subscription.updated",
);

// Broadcast to the team, so teammates' file lists update live (see the files page).
export const fileUploaded = defineEvent<{ fileId: string; userId: string; organizationId: string | null }>(
  "file.uploaded",
  {
    broadcast: {
      on: (e) => (e.organizationId ? realtime.team(e.organizationId) : []),
      with: (e) => ({ fileId: e.fileId, userId: e.userId }),
    },
  },
);
