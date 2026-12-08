import { Client } from "@upstash/qstash";
import { env } from "@/env";
import { toSeconds } from "../duration";
import type { Envelope, QueueDriver } from "../types";

/**
 * Upstash QStash: serverless queue. QStash POSTs each job to
 * /api/queue (see src/app/api/queue/route.ts), retrying on non-2xx.
 */
export function qstashDriver(): QueueDriver {
  if (!env.QSTASH_TOKEN) throw new Error("QSTASH_TOKEN is required for QUEUE_DRIVER=qstash");
  const client = new Client({ token: env.QSTASH_TOKEN });
  return {
    async push(job, payload, options) {
      const res = await client.publishJSON({
        url: `${env.APP_URL}/api/queue`,
        body: { name: job.name, payload } satisfies Envelope,
        retries: job.options.retries ?? 3,
        delay: options.delay ? toSeconds(options.delay) : undefined,
      });
      return { id: res.messageId };
    },
  };
}
