import { z } from "zod";
import { defineJob } from "@/kit/queue";
import { ai } from "@/kit/ai";
import { chats } from "@/kit/ai/chats";
import { realtime } from "@/kit/realtime";

/** Names a new chat from its first message, using the fast model, off the request path. */
export const generateChatTitle = defineJob({
  name: "generate-chat-title",
  schema: z.object({ chatId: z.string(), organizationId: z.string(), userId: z.string(), firstMessage: z.string() }),
  retries: 2,
  async handle({ chatId, organizationId, userId, firstMessage }) {
    const { output } = await ai.object({
      alias: "fast",
      schema: z.object({ title: z.string().describe("3 to 6 words, no quotes or trailing punctuation") }),
      prompt: `Write a short title for a chat that starts with this message:\n\n${firstMessage.slice(0, 2000)}`,
      usage: { organizationId, userId, feature: "chat-title" },
    });
    await chats.rename(chatId, { organizationId, userId }, output.title);
    // The chat page shows the new title without a reload.
    await realtime.publish(realtime.user(userId), "chat.renamed", { chatId, title: output.title });
  },
});
