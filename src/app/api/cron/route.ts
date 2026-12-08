import { env } from "@/env";
import { runDueTasks } from "@/kit/scheduler";

/**
 * Scheduler entrypoint for serverless hosts. Call every minute, e.g. Vercel Cron
 * (see vercel.json) or `curl -H "Authorization: Bearer $CRON_SECRET" …/api/cron`.
 */
export async function GET(request: Request) {
  if (env.CRON_SECRET && request.headers.get("authorization") !== `Bearer ${env.CRON_SECRET}`) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const ran = await runDueTasks();
  return Response.json({ ran });
}
