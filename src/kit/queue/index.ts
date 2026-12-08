import { env } from "@/env";
import { syncDriver } from "./drivers/sync";
import { registerJob } from "./registry";
import type { DispatchOptions, JobOptions, QueueDriver } from "./types";

export type { JobContext, JobOptions, DispatchOptions, Duration } from "./types";
export { findJob, allJobs, loadJobs } from "./registry";

const g = globalThis as unknown as { __kitQueue?: QueueDriver };

async function driver(): Promise<QueueDriver> {
  if (!g.__kitQueue) {
    if (env.QUEUE_DRIVER === "redis") {
      g.__kitQueue = (await import("./drivers/redis")).redisDriver;
    } else if (env.QUEUE_DRIVER === "qstash") {
      g.__kitQueue = (await import("./drivers/qstash")).qstashDriver();
    } else {
      g.__kitQueue = syncDriver;
    }
  }
  return g.__kitQueue;
}

export type Job<P> = {
  name: string;
  options: JobOptions<P>;
  /** Push onto the queue (driver chosen by QUEUE_DRIVER). */
  dispatch(payload: P, options?: DispatchOptions): Promise<{ id?: string }>;
  /** Run right now in this process, skipping the queue. */
  dispatchSync(payload: P): Promise<{ id?: string }>;
};

/**
 * Define a background job — the kit's equivalent of a Laravel Job class.
 *
 *   export const sendInvoice = defineJob({
 *     name: "send-invoice",
 *     schema: z.object({ invoiceId: z.string() }),
 *     retries: 5,
 *     async handle({ invoiceId }) { ... },
 *   })
 *
 *   await sendInvoice.dispatch({ invoiceId }, { delay: "10m" })
 *
 * Export every job from src/jobs/index.ts so workers can find it.
 */
export function defineJob<P = void>(options: JobOptions<P>): Job<P> {
  const job: Job<P> = {
    name: options.name,
    options,
    async dispatch(payload, dispatchOptions = {}) {
      const data = options.schema ? options.schema.parse(payload) : payload;
      return (await driver()).push(job, data, dispatchOptions);
    },
    async dispatchSync(payload) {
      return syncDriver.push(job, payload, {});
    },
  };
  registerJob(job);
  return job;
}

export const queue = {
  /** Swap the driver (tests: queue.use(fakeDriver)). */
  use(custom: QueueDriver) {
    g.__kitQueue = custom;
  },
};
