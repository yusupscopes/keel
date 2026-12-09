import { z } from "zod";

/**
 * Typed, validated environment variables.
 * Every config value in the kit flows through here, so a typo in .env
 * fails fast with a readable error instead of a runtime surprise.
 */
const bool = z
  .enum(["true", "false", "1", "0", ""])
  .default("false")
  .transform((v) => v === "true" || v === "1");

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),

  APP_NAME: z.string().default("Keel"),
  APP_URL: z.url().default("http://localhost:3000"),

  DATABASE_URL: z.string().default("postgres://keel:keel@localhost:5432/keel"),

  BETTER_AUTH_SECRET: z.string().min(32).default("dev-secret-change-me-dev-secret-change-me"),
  GITHUB_CLIENT_ID: z.string().optional(),
  GITHUB_CLIENT_SECRET: z.string().optional(),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),

  REDIS_URL: z.string().default("redis://localhost:6379"),

  QUEUE_DRIVER: z.enum(["sync", "redis", "qstash"]).default("sync"),
  QSTASH_TOKEN: z.string().optional(),
  QSTASH_CURRENT_SIGNING_KEY: z.string().optional(),
  QSTASH_NEXT_SIGNING_KEY: z.string().optional(),

  CACHE_DRIVER: z.enum(["memory", "redis"]).default("memory"),

  MAIL_DRIVER: z.enum(["log", "smtp", "resend"]).default("log"),
  MAIL_FROM: z.string().default("Keel <hello@example.com>"),
  SMTP_HOST: z.string().default("localhost"),
  SMTP_PORT: z.coerce.number().default(1025),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),

  STORAGE_DRIVER: z.enum(["local", "s3"]).default("local"),
  S3_ENDPOINT: z.string().optional(),
  S3_REGION: z.string().default("us-east-1"),
  S3_BUCKET: z.string().default("keel"),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  S3_PUBLIC_URL: z.string().optional(),
  S3_FORCE_PATH_STYLE: bool,

  BILLING_DRIVER: z.enum(["stripe"]).default("stripe"),
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  STRIPE_PRICE_PRO_MONTHLY: z.string().optional(),
  STRIPE_PRICE_PRO_YEARLY: z.string().optional(),

  CRON_SECRET: z.string().optional(),

  // Realtime (broadcasting). pusher = any Pusher-protocol server: Pusher, Soketi, Reverb, Ably's adapter.
  REALTIME_DRIVER: z.enum(["log", "pusher"]).default("log"),
  PUSHER_APP_ID: z.string().optional(),
  PUSHER_APP_KEY: z.string().optional(),
  PUSHER_APP_SECRET: z.string().optional(),
  PUSHER_APP_CLUSTER: z.string().default("mt1"),
  PUSHER_HOST: z.string().optional(), // set for self-hosted servers (Soketi); leave empty for Pusher
  PUSHER_PORT: z.string().optional(),
  PUSHER_SCHEME: z.enum(["http", "https"]).default("https"),

  // AI (Vercel AI SDK). Models per provider live in src/config/ai.ts.
  AI_PROVIDER: z.enum(["fake", "anthropic", "openai", "gateway"]).default("fake"),
  AI_MODEL: z.string().optional(), // overrides the "default" model alias
  AI_MODEL_FAST: z.string().optional(), // overrides the "fast" model alias
  ANTHROPIC_API_KEY: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  AI_GATEWAY_API_KEY: z.string().optional(),
});

// Treat empty strings in .env as "not set" so defaults/optionals apply.
const raw = Object.fromEntries(
  Object.entries(process.env).filter(([, v]) => v !== ""),
);

const parsed = schema.safeParse(raw);
if (!parsed.success) {
  console.error("❌ Invalid environment variables:\n", z.prettifyError(parsed.error));
  throw new Error("Invalid environment variables");
}

if (
  parsed.data.NODE_ENV === "production" &&
  parsed.data.BETTER_AUTH_SECRET.startsWith("dev-secret") &&
  process.env.NEXT_PHASE !== "phase-production-build"
) {
  throw new Error("BETTER_AUTH_SECRET must be set in production");
}

export const env = parsed.data;
export type Env = typeof env;
