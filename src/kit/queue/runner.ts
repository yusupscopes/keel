import { logger } from "@/kit/logger";
import type { AnyJob, JobContext } from "./types";

/** Validate the payload and run a job's handler once. Throws on failure. */
export async function runJob(job: AnyJob, payload: unknown, ctx: JobContext) {
  const data = job.options.schema ? job.options.schema.parse(payload) : payload;
  const started = Date.now();
  await job.options.handle(data, ctx);
  logger.debug(`[queue] ${job.name} done in ${Date.now() - started}ms`, { attempt: ctx.attempt });
}

/** Persist a permanently failed job and call its `failed` hook. */
export async function recordFailure(job: AnyJob, payload: unknown, error: Error, attempts: number) {
  logger.error(`[queue] ${job.name} failed permanently after ${attempts} attempt(s)`, {
    error: error.message,
  });
  try {
    const { db } = await import("@/db");
    const { failedJob } = await import("@/db/schema");
    await db.insert(failedJob).values({
      name: job.name,
      payload: (payload ?? null) as object,
      error: error.stack ?? error.message,
      attempts,
    });
  } catch (e) {
    logger.error("[queue] could not record failed job", { error: String(e) });
  }
  try {
    await job.options.failed?.(payload, error);
  } catch (e) {
    logger.error(`[queue] ${job.name} failed() hook threw`, { error: String(e) });
  }
}
