"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { env } from "@/env";
import { db } from "@/db";
import { file } from "@/db/schema";
import { requireTeam } from "@/auth/session";
import { storage } from "@/kit/storage";
import { realtime } from "@/kit/realtime";
import { fileUploaded } from "@/events";

const MAX_BYTES = 10 * 1024 * 1024;

export async function uploadFile(_: unknown, formData: FormData) {
  const { user, team } = await requireTeam();
  const upload = formData.get("file");
  if (!(upload instanceof File) || upload.size === 0) return { error: "Choose a file first." };
  if (upload.size > MAX_BYTES) return { error: "Files must be 10 MB or smaller." };

  const visibility = formData.get("visibility") === "public" ? "public" : "private";
  const key = await storage.putFile(`teams/${team.id}`, upload, { visibility });
  const [row] = await db
    .insert(file)
    .values({
      userId: user.id,
      organizationId: team.id,
      disk: env.STORAGE_DRIVER,
      path: key,
      name: upload.name,
      mimeType: upload.type,
      size: upload.size,
      visibility,
    })
    .returning();
  await fileUploaded.emit({ fileId: row.id, userId: user.id, organizationId: team.id });
  revalidatePath("/files");
  return { ok: true };
}

export async function deleteFile(id: string) {
  const { team } = await requireTeam();
  const [row] = await db
    .delete(file)
    .where(and(eq(file.id, id), eq(file.organizationId, team.id)))
    .returning();
  if (row) {
    await storage.delete(row.path);
    // Publishing directly (no event needed): teammates' file lists drop the row live.
    await realtime.publish(realtime.team(team.id), "file.deleted", { fileId: row.id });
  }
  revalidatePath("/files");
}
