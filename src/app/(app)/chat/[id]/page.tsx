import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireTeam } from "@/auth/session";
import type { AssistantUIMessage } from "@/ai/assistant";
import { aiConfig } from "@/config/ai";
import { chats } from "@/kit/ai/chats";
import { realtime } from "@/kit/realtime";
import { ChatView } from "./chat-view";

export const metadata: Metadata = { title: "Assistant" };

export default async function ChatPage({ params }: PageProps<"/chat/[id]">) {
  const { id } = await params;
  const { user, team } = await requireTeam();
  const chat = await chats.find(id, { organizationId: team.id, userId: user.id });
  if (!chat) notFound();

  return (
    <ChatView
      id={chat.id}
      title={chat.title}
      userChannel={realtime.user(user.id)}
      initialMessages={chat.messages as AssistantUIMessage[]}
      suggestions={[...aiConfig.chat.suggestions]}
    />
  );
}
