"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { failedJob } from "@/db/schema";
import { requireAdmin } from "@/auth/session";
import { retryFailedJobs } from "@/kit/queue/failed";

export async function retryJob(id?: string) {
  await requireAdmin();
  await retryFailedJobs(id);
  revalidatePath("/admin/jobs");
}

export async function deleteJob(id?: string) {
  await requireAdmin();
  if (id) await db.delete(failedJob).where(eq(failedJob.id, id));
  else await db.delete(failedJob);
  revalidatePath("/admin/jobs");
}
