"use server";

import { revalidatePath } from "next/cache";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { notification } from "@/db/schema";
import { requireUser } from "@/auth/session";

export async function markAllRead() {
  const user = await requireUser();
  await db
    .update(notification)
    .set({ readAt: new Date() })
    .where(and(eq(notification.userId, user.id), isNull(notification.readAt)));
  revalidatePath("/", "layout");
}

export async function markRead(id: string) {
  const user = await requireUser();
  await db
    .update(notification)
    .set({ readAt: new Date() })
    .where(and(eq(notification.id, id), eq(notification.userId, user.id)));
  revalidatePath("/", "layout");
}
