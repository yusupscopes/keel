import { logger } from "@/kit/logger";
import { recordFailure, runJob } from "../runner";
import type { QueueDriver } from "../types";

/**
 * Runs the job immediately, in-process, with retries. Ideal for local dev
 * and tests. Delays are ignored (logged), since there's no worker to wait.
 */
export const syncDriver: QueueDriver = {
  async push(job, payload, options) {
    if (options.delay) logger.debug(`[queue:sync] ignoring delay for ${job.name}`);
    const maxAttempts = (job.options.retries ?? 3) + 1;
    let lastError: Error | undefined;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        await runJob(job, payload, { attempt, maxAttempts });
        return {};
      } catch (e) {
        lastError = e instanceof Error ? e : new Error(String(e));
        logger.warn(`[queue:sync] ${job.name} attempt ${attempt}/${maxAttempts} failed`, {
          error: lastError.message,
        });
      }
    }
    await recordFailure(job, payload, lastError!, maxAttempts);
    return {};
  },
};
