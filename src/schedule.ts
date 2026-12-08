import { schedule } from "@/kit/scheduler";
import { pruneNotifications } from "@/jobs";

/**
 * Scheduled tasks. Runs inside `pnpm worker`, or via GET /api/cron every minute.
 * List them with `pnpm keel schedule:list`.
 */
schedule.job(pruneNotifications).daily();

schedule
  .call("heartbeat", () => console.log(`[schedule] heartbeat ${new Date().toISOString()}`))
  .hourly();
