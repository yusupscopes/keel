"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireTeam } from "@/auth/session";
import { chats } from "@/kit/ai/chats";

export async function newChat() {
  const { user, team } = await requireTeam();
  const row = await chats.create({ organizationId: team.id, userId: user.id });
  redirect(`/chat/${row.id}`);
}

export async function deleteChat(id: string) {
  const { user, team } = await requireTeam();
  await chats.delete(id, { organizationId: team.id, userId: user.id });
  revalidatePath("/chat");
  redirect("/chat");
}
