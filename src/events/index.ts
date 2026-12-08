import { defineEvent } from "@/kit/events";

/**
 * Domain events. Emit with `await userRegistered.emit({...})`,
 * react to them in src/listeners/index.ts.
 */
export const userRegistered = defineEvent<{ userId: string; email: string; name: string }>("user.registered");

export const subscriptionUpdated = defineEvent<{ organizationId: string; planId: string; status: string }>(
  "subscription.updated",
);

export const fileUploaded = defineEvent<{ fileId: string; userId: string; organizationId: string | null }>(
  "file.uploaded",
);
