import type { UIMessage } from "ai";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { chat } from "@/db/schema";

/**
 * Persisted chats. Every query is scoped to the owner (team + user):
 * pass the ids from `requireTeam()`, never ids from the request body alone.
 */
export type ChatOwner = { organizationId: string; userId: string };

const owned = (id: string, owner: ChatOwner) =>
  and(eq(chat.id, id), eq(chat.organizationId, owner.organizationId), eq(chat.userId, owner.userId));

export const chats = {
  async create(owner: ChatOwner) {
    const [row] = await db.insert(chat).values(owner).returning();
    return row;
  },

  async find(id: string, owner: ChatOwner) {
    const [row] = await db.select().from(chat).where(owned(id, owner)).limit(1);
    return row ?? null;
  },

  async list(owner: ChatOwner, limit = 50) {
    return db
      .select({ id: chat.id, title: chat.title, updatedAt: chat.updatedAt })
      .from(chat)
      .where(and(eq(chat.organizationId, owner.organizationId), eq(chat.userId, owner.userId)))
      .orderBy(desc(chat.updatedAt))
      .limit(limit);
  },

  async saveMessages(id: string, owner: ChatOwner, messages: UIMessage[]) {
    await db.update(chat).set({ messages }).where(owned(id, owner));
  },

  async rename(id: string, owner: ChatOwner, title: string) {
    await db.update(chat).set({ title: title.slice(0, 120) }).where(owned(id, owner));
  },

  async delete(id: string, owner: ChatOwner) {
    await db.delete(chat).where(owned(id, owner));
  },
};

/** Plain text of a message, for titles and previews. */
export function messageText(message: UIMessage) {
  return message.parts
    .map((p) => (p.type === "text" ? p.text : ""))
    .join(" ")
    .trim();
}
