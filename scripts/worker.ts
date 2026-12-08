/**
 * Long-running worker: processes queued jobs (QUEUE_DRIVER=redis) and runs
 * the scheduler every minute. Start with `pnpm worker`.
 */
import "dotenv/config";

async function main() {
  const { env } = await import("@/env");
  const { logger } = await import("@/kit/logger");
  const { runDueTasks } = await import("@/kit/scheduler");

  const queues = (process.env.WORKER_QUEUES ?? "default").split(",");
  const concurrency = Number(process.env.WORKER_CONCURRENCY ?? 5);
  const closers: (() => Promise<unknown>)[] = [];

  if (env.QUEUE_DRIVER === "redis") {
    const { startRedisWorkers } = await import("@/kit/queue/drivers/redis");
    const workers = await startRedisWorkers(queues, concurrency);
    closers.push(...workers.map((w) => () => w.close()));
  } else {
    logger.info(`[worker] QUEUE_DRIVER=${env.QUEUE_DRIVER}: no queue to consume, running scheduler only`);
  }

  if (process.env.WORKER_SCHEDULER !== "false") {
    const tick = () => runDueTasks().catch((e) => logger.error("[schedule] tick failed", { error: String(e) }));
    // Align to the start of each minute.
    const msToNextMinute = 60_000 - (Date.now() % 60_000);
    let interval: NodeJS.Timeout | undefined;
    const timeout = setTimeout(() => {
      tick();
      interval = setInterval(tick, 60_000);
    }, msToNextMinute);
    closers.push(async () => {
      clearTimeout(timeout);
      clearInterval(interval);
    });
    logger.info("[worker] scheduler started");
  }

  async function shutdown(signal: string) {
    logger.info(`[worker] ${signal} received, shutting down…`);
    await Promise.allSettled(closers.map((c) => c()));
    process.exit(0);
  }
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
