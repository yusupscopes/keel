import { defineJob } from "@/kit/queue";
import { deliver, findNotification, type Notifiable } from "./index";

/** Internal job used by queued notifications. */
export const sendNotificationJob = defineJob<{ type: string; user: Notifiable; data: unknown }>({
  name: "kit:send-notification",
  retries: 3,
  async handle({ type, user, data }) {
    await import("@/notifications"); // make sure definitions are registered
    const n = findNotification(type);
    if (!n) throw new Error(`Notification "${type}" not found. Export it from src/notifications/index.ts`);
    await deliver(user, n, data);
  },
});
