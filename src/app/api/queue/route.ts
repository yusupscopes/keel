import { Receiver } from "@upstash/qstash";
import { env } from "@/env";
import { findJob, loadJobs } from "@/kit/queue";
import { recordFailure, runJob } from "@/kit/queue/runner";
import type { Envelope } from "@/kit/queue/types";

/** Receives jobs pushed by QStash (QUEUE_DRIVER=qstash). Non-2xx → QStash retries. */
export async function POST(request: Request) {
  if (!env.QSTASH_CURRENT_SIGNING_KEY || !env.QSTASH_NEXT_SIGNING_KEY) {
    return Response.json({ error: "QStash signing keys not configured" }, { status: 500 });
  }
  const body = await request.text();
  const receiver = new Receiver({
    currentSigningKey: env.QSTASH_CURRENT_SIGNING_KEY,
    nextSigningKey: env.QSTASH_NEXT_SIGNING_KEY,
  });
  const valid = await receiver
    .verify({ signature: request.headers.get("upstash-signature") ?? "", body })
    .catch(() => false);
  if (!valid) return Response.json({ error: "Invalid signature" }, { status: 401 });

  await loadJobs();
  const { name, payload } = JSON.parse(body) as Envelope;
  const job = findJob(name);
  if (!job) return Response.json({ error: `Unknown job ${name}` }, { status: 400 });

  const retried = Number(request.headers.get("upstash-retried") ?? 0);
  const maxAttempts = (job.options.retries ?? 3) + 1;
  try {
    await runJob(job, payload, { attempt: retried + 1, maxAttempts });
    return Response.json({ ok: true });
  } catch (e) {
    const error = e instanceof Error ? e : new Error(String(e));
    if (retried + 1 >= maxAttempts) await recordFailure(job, payload, error, maxAttempts);
    return Response.json({ error: error.message }, { status: 500 });
  }
}
