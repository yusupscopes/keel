import type { ReactElement } from "react";
import { createElement } from "react";
import { mail } from "@/kit/mail";
import { logger } from "@/kit/logger";

/**
 * Notifications — one message, many channels (Laravel-style).
 *
 *   // src/notifications/invoice-paid.ts
 *   export const invoicePaid = defineNotification<{ amount: number }>({
 *     type: "invoice-paid",
 *     via: ["mail", "database", "broadcast"],   // broadcast = live bell, see @/kit/realtime
 *     queue: true,
 *     toDatabase: (user, d) => ({ title: "Payment received", body: `$${d.amount}` }),
 *     // toMail is optional — defaults to the generic template using toDatabase()
 *   })
 *
 *   await notify(user, invoicePaid, { amount: 42 })
 */
export type Notifiable = { id: string; email: string; name: string };

export type DatabaseMessage = {
  title: string;
  body?: string;
  actionUrl?: string;
  data?: Record<string, unknown>;
};

export type MailContent = { subject: string; react: ReactElement };

export type Channel = "mail" | "database" | "broadcast";

export type NotificationDefinition<D> = {
  type: string;
  via: Channel[] | ((user: Notifiable, data: D) => Channel[]);
  /** Deliver through the queue instead of inline. Default false. */
  queue?: boolean;
  toDatabase?: (user: Notifiable, data: D) => DatabaseMessage;
  toMail?: (user: Notifiable, data: D) => MailContent;
  /** What the browser receives on the user's channel. Default: toDatabase(). Keep it small. */
  toBroadcast?: (user: Notifiable, data: D) => Record<string, unknown>;
};

/** What `useEvent(realtime.user(id), "notification", …)` receives. */
export type BroadcastNotification = { type: string } & Partial<DatabaseMessage> & Record<string, unknown>;

const g = globalThis as unknown as { __kitNotifications?: Map<string, NotificationDefinition<any>> }; // eslint-disable-line @typescript-eslint/no-explicit-any
const registry = (g.__kitNotifications ??= new Map());

export function defineNotification<D = void>(def: NotificationDefinition<D>) {
  registry.set(def.type, def);
  return def;
}

export function findNotification(type: string) {
  return registry.get(type);
}

/** Send a notification to one or many users. */
export async function notify<D>(
  users: Notifiable | Notifiable[],
  notification: NotificationDefinition<D>,
  data: D,
) {
  for (const user of [users].flat()) {
    if (notification.queue) {
      const { sendNotificationJob } = await import("./job");
      await sendNotificationJob.dispatch({
        type: notification.type,
        user: { id: user.id, email: user.email, name: user.name },
        data,
      });
    } else {
      await deliver(user, notification, data);
    }
  }
}

/** Deliver on every channel now. Used inline and by the queue job. */
export async function deliver<D>(user: Notifiable, n: NotificationDefinition<D>, data: D) {
  const via = typeof n.via === "function" ? n.via(user, data) : n.via;
  // Broadcast last, so a browser that refreshes on the push already sees the database row.
  const channels = [...via.filter((c) => c !== "broadcast"), ...via.filter((c) => c === "broadcast")];
  const db = n.toDatabase?.(user, data);

  for (const channel of channels) {
    try {
      if (channel === "database") {
        if (!db) throw new Error(`${n.type}: "database" channel needs toDatabase()`);
        const { db: client } = await import("@/db");
        const { notification } = await import("@/db/schema");
        await client.insert(notification).values({
          userId: user.id,
          type: n.type,
          title: db.title,
          body: db.body,
          actionUrl: db.actionUrl,
          data: db.data,
        });
      } else if (channel === "mail") {
        const content = n.toMail?.(user, data) ?? (await defaultMail(db, n.type));
        await mail.send({ to: user.email, ...content });
      } else if (channel === "broadcast") {
        const message = n.toBroadcast?.(user, data) ?? db;
        if (!message) throw new Error(`${n.type}: "broadcast" channel needs toBroadcast() or toDatabase()`);
        const { realtime } = await import("@/kit/realtime");
        const { kitEvents } = await import("@/kit/realtime/channels");
        const payload: BroadcastNotification = { type: n.type, ...message };
        await realtime.publish(realtime.user(user.id), kitEvents.notification, payload);
      }
    } catch (e) {
      logger.error(`[notify] ${n.type} via ${channel} failed`, { error: String(e) });
      throw e;
    }
  }
}

async function defaultMail(db: DatabaseMessage | undefined, type: string): Promise<MailContent> {
  if (!db) throw new Error(`${type}: "mail" channel needs toMail() or toDatabase()`);
  const { default: NotificationEmail } = await import("@/emails/notification");
  const { env } = await import("@/env");
  const actionUrl = db.actionUrl?.startsWith("/") ? env.APP_URL + db.actionUrl : db.actionUrl;
  return {
    subject: db.title,
    react: createElement(NotificationEmail, { title: db.title, body: db.body ?? "", actionUrl }),
  };
}
