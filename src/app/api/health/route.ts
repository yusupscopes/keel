import { sql } from "drizzle-orm";
import { connection } from "next/server";
import { db } from "@/db";
import { env } from "@/env";
import { redis } from "@/kit/redis";

/**
 * Liveness check for load balancers, Docker healthchecks and uptime monitors.
 * 200 when the app can reach what it needs, 503 otherwise. Says which check failed, never why.
 */
export async function GET() {
  await connection();
  const usesRedis = env.QUEUE_DRIVER === "redis" || env.CACHE_DRIVER === "redis";
  const checks: Record<string, () => Promise<unknown>> = {
    database: () => db.execute(sql`select 1`),
    ...(usesRedis ? { redis: () => redis().ping() } : {}),
  };

  const results: Record<string, "ok" | "fail"> = {};
  await Promise.all(
    Object.entries(checks).map(async ([name, check]) => {
      const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 3000));
      results[name] = await Promise.race([check(), timeout]).then(
        () => "ok" as const,
        () => "fail" as const,
      );
    }),
  );

  const ok = Object.values(results).every((r) => r === "ok");
  return Response.json({ status: ok ? "ok" : "fail", checks: results }, { status: ok ? 200 : 503 });
}
