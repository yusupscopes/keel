import { Queue, Worker, type Job as BullJob } from "bullmq";
import { logger } from "@/kit/logger";
import { redis } from "@/kit/redis";
import { toSeconds } from "../duration";
import { findJob, loadJobs } from "../registry";
import { recordFailure, runJob } from "../runner";
import type { Envelope, QueueDriver } from "../types";

const queues = new Map<string, Queue>();

function queue(name: string) {
  let q = queues.get(name);
  if (!q) {
    q = new Queue(name, { connection: redis() });
    queues.set(name, q);
  }
  return q;
}

/** BullMQ + Redis. Run `pnpm worker` to process jobs. */
export const redisDriver: QueueDriver = {
  async push(job, payload, options) {
    const retries = job.options.retries ?? 3;
    const added = await queue(job.options.queue ?? "default").add(
      job.name,
      { name: job.name, payload } satisfies Envelope,
      {
        attempts: retries + 1,
        backoff: { type: "exponential", delay: (job.options.backoff ?? 10) * 1000 },
        delay: options.delay ? toSeconds(options.delay) * 1000 : undefined,
        removeOnComplete: 1000,
        removeOnFail: 5000,
      },
    );
    return { id: added.id };
  },
};

/** Start BullMQ workers for the given queues. Used by `pnpm worker`. */
export async function startRedisWorkers(queueNames = ["default"], concurrency = 5) {
  await loadJobs();
  return queueNames.map((name) => {
    const worker = new Worker<Envelope>(
      name,
      async (bull: BullJob<Envelope>) => {
        const job = findJob(bull.data.name);
        if (!job) throw new Error(`Unknown job "${bull.data.name}". Is it exported from src/jobs/index.ts?`);
        const maxAttempts = bull.opts.attempts ?? 1;
        try {
          await runJob(job, bull.data.payload, {
            attempt: bull.attemptsMade + 1,
            maxAttempts,
            jobId: bull.id,
          });
        } catch (e) {
          const error = e instanceof Error ? e : new Error(String(e));
          if (bull.attemptsMade + 1 >= maxAttempts) {
            await recordFailure(job, bull.data.payload, error, maxAttempts);
          }
          throw error;
        }
      },
      { connection: redis(), concurrency },
    );
    worker.on("ready", () => logger.info(`[worker] listening on queue "${name}"`));
    worker.on("failed", (j, err) => logger.warn(`[worker] ${j?.name} failed: ${err.message}`));
    return worker;
  });
}
