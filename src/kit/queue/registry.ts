import type { AnyJob } from "./types";

/** name → job definition. Populated as job modules are imported. */
const g = globalThis as unknown as { __kitJobs?: Map<string, AnyJob> };
const jobs = (g.__kitJobs ??= new Map<string, AnyJob>());

export function registerJob(job: AnyJob) {
  jobs.set(job.name, job);
}

/**
 * Find a job by name. Worker contexts (BullMQ worker, QStash endpoint) call
 * `loadJobs()` first so every job in src/jobs is registered.
 */
export function findJob(name: string): AnyJob | undefined {
  return jobs.get(name);
}

export function allJobs(): AnyJob[] {
  return [...jobs.values()];
}

/** Import every job module (app jobs + the kit's internal jobs). */
export async function loadJobs() {
  await import("@/jobs");
  await import("@/kit/mail/job");
  await import("@/kit/notifications/job");
  await import("@/kit/events/job");
  await import("@/kit/realtime/job");
}
