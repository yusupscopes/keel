import { Cron } from "croner";
import { cache } from "@/kit/cache";
import { logger } from "@/kit/logger";
import type { Job } from "@/kit/queue";

/**
 * Task scheduler (Laravel's `Schedule`). Declare tasks in src/schedule.ts:
 *
 *   schedule.job(pruneNotifications).daily()
 *   schedule.call("ping", async () => { ... }).everyFiveMinutes()
 *
 * Run it with either:
 *   - `pnpm worker` (long-running: checks every minute), or
 *   - a cron hitting GET /api/cron every minute (Vercel Cron / any cron).
 */
export class ScheduledTask {
  expression = "* * * * *";
  tz?: string;
  overlap = true;

  constructor(
    public name: string,
    public run: () => Promise<unknown>,
  ) {}

  cron(expression: string) {
    this.expression = expression;
    return this;
  }
  everyMinute() {
    return this.cron("* * * * *");
  }
  everyFiveMinutes() {
    return this.cron("*/5 * * * *");
  }
  everyFifteenMinutes() {
    return this.cron("*/15 * * * *");
  }
  hourly() {
    return this.cron("0 * * * *");
  }
  daily() {
    return this.cron("0 0 * * *");
  }
  /** "13:30" */
  dailyAt(time: string) {
    const [h, m = "0"] = time.split(":");
    return this.cron(`${Number(m)} ${Number(h)} * * *`);
  }
  weekly() {
    return this.cron("0 0 * * 0");
  }
  monthly() {
    return this.cron("0 0 1 * *");
  }
  timezone(tz: string) {
    this.tz = tz;
    return this;
  }
  /** Skip a run while the previous one is still going (needs a shared cache in multi-instance setups). */
  withoutOverlapping() {
    this.overlap = false;
    return this;
  }

  isDue(date: Date) {
    return new Cron(this.expression, { paused: true, timezone: this.tz }).match(date);
  }

  nextRun() {
    return new Cron(this.expression, { paused: true, timezone: this.tz }).nextRun();
  }
}

const g = globalThis as unknown as { __kitSchedule?: Map<string, ScheduledTask> };
const tasks = (g.__kitSchedule ??= new Map<string, ScheduledTask>());

export const schedule = {
  /** Dispatch a queued job on a schedule. */
  job<P>(job: Job<P>, payload?: P) {
    const task = new ScheduledTask(job.name, () => job.dispatch(payload as P));
    tasks.set(task.name, task);
    return task;
  },
  /** Run an arbitrary function on a schedule. */
  call(name: string, fn: () => Promise<unknown> | unknown) {
    const task = new ScheduledTask(name, async () => fn());
    tasks.set(name, task);
    return task;
  },
  tasks: () => [...tasks.values()],
  clear: () => tasks.clear(),
};

export async function loadSchedule() {
  await import("@/schedule");
}

/**
 * Run every task due at `now` (minute precision). Safe to call from several
 * instances at once when CACHE_DRIVER=redis: each minute runs only once.
 */
export async function runDueTasks(now = new Date()) {
  await loadSchedule();
  const minute = new Date(now);
  minute.setSeconds(0, 0);
  const ran: string[] = [];

  for (const task of schedule.tasks()) {
    if (!task.isDue(minute)) continue;
    const claimed = await cache.increment(`schedule:${task.name}:${minute.getTime()}`, 1, 120);
    if (claimed !== 1) continue;

    const lockKey = `schedule:lock:${task.name}`;
    if (!task.overlap) {
      if ((await cache.increment(lockKey, 1, 3600)) !== 1) {
        logger.info(`[schedule] ${task.name} still running, skipped`);
        continue;
      }
    }
    try {
      logger.info(`[schedule] running ${task.name}`);
      await task.run();
      ran.push(task.name);
    } catch (e) {
      logger.error(`[schedule] ${task.name} failed`, { error: String(e) });
    } finally {
      if (!task.overlap) await cache.forget(lockKey);
    }
  }
  return ran;
}
