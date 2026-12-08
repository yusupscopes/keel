import { cache } from "@/kit/cache";

/**
 * Fixed-window rate limiter backed by the cache driver.
 *
 *   const { success, remaining } = await rateLimit(`login:${ip}`, { max: 5, windowSeconds: 60 })
 *   if (!success) return new Response("Too many requests", { status: 429 })
 */
export async function rateLimit(
  key: string,
  { max, windowSeconds }: { max: number; windowSeconds: number },
) {
  const window = Math.floor(Date.now() / 1000 / windowSeconds);
  const count = await cache.increment(`ratelimit:${key}:${window}`, 1, windowSeconds);
  const resetAt = (window + 1) * windowSeconds * 1000;
  return { success: count <= max, remaining: Math.max(0, max - count), resetAt };
}
