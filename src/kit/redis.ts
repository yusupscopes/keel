import IORedis, { type Redis } from "ioredis";
import { env } from "@/env";

/**
 * Lazily-created shared Redis connection (survives HMR in dev).
 * BullMQ requires `maxRetriesPerRequest: null`.
 */
const g = globalThis as unknown as { __kitRedis?: Redis };

export function redis(): Redis {
  if (!g.__kitRedis) {
    g.__kitRedis = new IORedis(env.REDIS_URL, {
      maxRetriesPerRequest: null,
      lazyConnect: false,
    });
  }
  return g.__kitRedis;
}
