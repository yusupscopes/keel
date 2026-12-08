import { index, integer, json, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import type { UIMessage } from "ai";
import { organization, user } from "./auth";

const id = () =>
  text()
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());

/**
 * A persisted AI chat. Messages are stored in the AI SDK's UIMessage format.
 * `json` (not `jsonb`) keeps key order stable, so replayed tool calls don't break prompt caching.
 */
export const chat = pgTable(
  "chat",
  {
    id: id(),
    organizationId: text()
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    title: text().notNull().default("New chat"),
    messages: json().$type<UIMessage[]>().notNull().default([]),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (t) => [index("chat_owner_idx").on(t.organizationId, t.userId, t.updatedAt)],
);

/** One row per model call. Powers per-team monthly quotas and usage reporting. */
export const aiUsage = pgTable(
  "ai_usage",
  {
    id: id(),
    organizationId: text().references(() => organization.id, { onDelete: "cascade" }),
    userId: text().references(() => user.id, { onDelete: "set null" }),
    feature: text().notNull(),
    model: text().notNull(),
    inputTokens: integer().notNull().default(0),
    outputTokens: integer().notNull().default(0),
    reasoningTokens: integer().notNull().default(0),
    cachedInputTokens: integer().notNull().default(0),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("ai_usage_org_idx").on(t.organizationId, t.createdAt)],
);
