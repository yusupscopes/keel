import { relations } from "drizzle-orm";
import { boolean, index, integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { organization, user } from "./auth";

/**
 * Tables used by the kit's batteries. Add your own app tables in new files
 * under src/db/schema/ and re-export them from ./index.ts.
 */

const id = () =>
  text()
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
const createdAt = () => timestamp({ withTimezone: true }).defaultNow().notNull();

/** In-app (database channel) notifications — powers the bell icon. */
export const notification = pgTable(
  "notification",
  {
    id: id(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    type: text().notNull(),
    title: text().notNull(),
    body: text(),
    actionUrl: text(),
    data: jsonb().$type<Record<string, unknown>>(),
    readAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("notification_user_idx").on(t.userId, t.readAt)],
);

/** Jobs that exhausted their retries. Retry them from /admin/jobs. */
export const failedJob = pgTable("failed_job", {
  id: id(),
  name: text().notNull(),
  payload: jsonb().notNull(),
  error: text().notNull(),
  attempts: integer().notNull().default(1),
  failedAt: createdAt(),
});

/** Audit / activity log. Write with `audit.log(...)` from "@/kit/audit". */
export const activityLog = pgTable(
  "activity_log",
  {
    id: id(),
    action: text().notNull(),
    actorId: text().references(() => user.id, { onDelete: "set null" }),
    organizationId: text().references(() => organization.id, { onDelete: "cascade" }),
    subjectType: text(),
    subjectId: text(),
    metadata: jsonb().$type<Record<string, unknown>>(),
    ipAddress: text(),
    createdAt: createdAt(),
  },
  (t) => [
    index("activity_log_org_idx").on(t.organizationId, t.createdAt),
    index("activity_log_actor_idx").on(t.actorId),
  ],
);

/** One billing subscription per team (organization). */
export const subscription = pgTable("subscription", {
  id: id(),
  organizationId: text()
    .notNull()
    .unique()
    .references(() => organization.id, { onDelete: "cascade" }),
  provider: text().notNull().default("stripe"),
  customerId: text().notNull(),
  subscriptionId: text().unique(),
  planId: text().notNull().default("free"),
  priceId: text(),
  status: text().notNull().default("inactive"),
  currentPeriodEnd: timestamp({ withTimezone: true }),
  cancelAtPeriodEnd: boolean().notNull().default(false),
  createdAt: createdAt(),
  updatedAt: timestamp({ withTimezone: true })
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
});

/** Metadata for uploaded files (the bytes live in the storage disk). */
export const file = pgTable(
  "file",
  {
    id: id(),
    userId: text().references(() => user.id, { onDelete: "set null" }),
    organizationId: text().references(() => organization.id, { onDelete: "cascade" }),
    disk: text().notNull(),
    path: text().notNull(),
    name: text().notNull(),
    mimeType: text(),
    size: integer().notNull().default(0),
    visibility: text().notNull().default("private"),
    createdAt: createdAt(),
  },
  (t) => [index("file_org_idx").on(t.organizationId)],
);

export const notificationRelations = relations(notification, ({ one }) => ({
  user: one(user, { fields: [notification.userId], references: [user.id] }),
}));

export const activityLogRelations = relations(activityLog, ({ one }) => ({
  actor: one(user, { fields: [activityLog.actorId], references: [user.id] }),
}));

export const subscriptionRelations = relations(subscription, ({ one }) => ({
  organization: one(organization, {
    fields: [subscription.organizationId],
    references: [organization.id],
  }),
}));

