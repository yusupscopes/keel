import { and, isNotNull, lt } from "drizzle-orm";
import { defineJob } from "@/kit/queue";
import { db } from "@/db";
import { notification } from "@/db/schema";
import { logger } from "@/kit/logger";

/** Deletes read notifications older than 30 days. Scheduled in src/schedule.ts. */
export const pruneNotifications = defineJob({
  name: "prune-notifications",
  async handle() {
    const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const deleted = await db
      .delete(notification)
      .where(and(isNotNull(notification.readAt), lt(notification.readAt, cutoff)))
      .returning({ id: notification.id });
    logger.info(`[prune-notifications] removed ${deleted.length} notification(s)`);
  },
});
