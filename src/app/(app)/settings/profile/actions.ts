"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth/server";
import { requireUser } from "@/auth/session";
import { storage } from "@/kit/storage";
import { audit } from "@/kit/audit";

export async function updateProfile(_: unknown, formData: FormData) {
  const user = await requireUser();
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { error: "Name is required." };

  let image: string | undefined;
  const avatar = formData.get("avatar");
  if (avatar instanceof File && avatar.size > 0) {
    if (!avatar.type.startsWith("image/") || avatar.type === "image/svg+xml") return { error: "Avatar must be a PNG, JPG, GIF or WebP image." };
    if (avatar.size > 2 * 1024 * 1024) return { error: "Avatar must be 2 MB or smaller." };
    const key = await storage.putFile(`avatars/${user.id}`, avatar, { visibility: "public" });
    image = storage.url(key);
  }

  await auth.api.updateUser({ headers: await headers(), body: { name, ...(image ? { image } : {}) } });
  await audit.log("user.profile_updated", { actorId: user.id });
  revalidatePath("/", "layout");
  return { ok: true };
}
