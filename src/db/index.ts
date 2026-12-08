import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "@/env";
import * as schema from "./schema";

/** Reuse one connection pool across HMR reloads in dev. */
const g = globalThis as unknown as { __kitPg?: ReturnType<typeof postgres> };
const client = g.__kitPg ?? postgres(env.DATABASE_URL, { max: 10 });
if (env.NODE_ENV !== "production") g.__kitPg = client;

export const db = drizzle(client, { schema, casing: "snake_case" });
export type DB = typeof db;
export { schema };
