import type { Metadata } from "next";
import { desc } from "drizzle-orm";
import { db } from "@/db";
import { failedJob } from "@/db/schema";
import { requireAdmin } from "@/auth/session";
import { SubmitButton } from "@/components/app/submit-button";
import { Card } from "@/components/ui/card";
import { deleteJob, retryJob } from "./actions";

export const metadata: Metadata = { title: "Failed jobs · Admin" };

export default async function FailedJobsPage() {
  await requireAdmin();
  const jobs = await db.select().from(failedJob).orderBy(desc(failedJob.failedAt)).limit(100);
  return (
    <div className="space-y-4">
      {jobs.length > 0 && (
        <div className="flex gap-2">
          <form action={retryJob.bind(null, undefined)}>
            <SubmitButton size="sm">Retry all</SubmitButton>
          </form>
          <form action={deleteJob.bind(null, undefined)}>
            <SubmitButton size="sm" variant="outline">
              Delete all
            </SubmitButton>
          </form>
        </div>
      )}
      <Card className="divide-y p-0">
        {jobs.length === 0 && <p className="text-muted-foreground p-6 text-sm">No failed jobs 🎉</p>}
        {jobs.map((j) => (
          <details key={j.id} className="p-4">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4">
              <span>
                <code className="font-medium">{j.name}</code>
                <span className="text-muted-foreground ml-3 text-xs">
                  {j.failedAt.toLocaleString()} · {j.attempts} attempts
                </span>
              </span>
              <span className="flex gap-2">
                <form action={retryJob.bind(null, j.id)}>
                  <SubmitButton size="sm" variant="outline">
                    Retry
                  </SubmitButton>
                </form>
                <form action={deleteJob.bind(null, j.id)}>
                  <SubmitButton size="sm" variant="ghost">
                    Delete
                  </SubmitButton>
                </form>
              </span>
            </summary>
            <pre className="bg-muted mt-3 overflow-x-auto rounded-md p-3 text-xs">{JSON.stringify(j.payload, null, 2)}</pre>
            <pre className="text-destructive mt-2 overflow-x-auto text-xs whitespace-pre-wrap">{j.error}</pre>
          </details>
        ))}
      </Card>
    </div>
  );
}
