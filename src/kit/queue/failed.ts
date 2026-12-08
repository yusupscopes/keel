import { eq } from "drizzle-orm";
import { db } from "@/db";
import { failedJob } from "@/db/schema";
import { findJob, loadJobs } from "./registry";
import type { Job } from "./index";

/** Re-dispatch failed jobs (one id, or all) and remove them from the table. */
export async function retryFailedJobs(id?: string) {
  await loadJobs();
  const rows = id
    ? await db.select().from(failedJob).where(eq(failedJob.id, id))
    : await db.select().from(failedJob);
  let count = 0;
  for (const row of rows) {
    const job = findJob(row.name) as Job<unknown> | undefined;
    if (!job) continue;
    await db.delete(failedJob).where(eq(failedJob.id, row.id));
    await job.dispatch(row.payload);
    count++;
  }
  return count;
}
