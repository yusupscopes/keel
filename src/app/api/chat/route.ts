import {
  convertToModelMessages,
  createIdGenerator,
  createUIMessageStreamResponse,
  toUIMessageStream,
  TypeValidationError,
  validateUIMessages,
} from "ai";
import { z } from "zod";
import { getActiveTeam, getSession } from "@/auth/session";
import { assistant, type AssistantUIMessage } from "@/ai/assistant";
import { aiConfig } from "@/config/ai";
import { ai, AiQuotaExceededError } from "@/kit/ai";
import { chats, messageText } from "@/kit/ai/chats";
import { rateLimit } from "@/kit/rate-limit";
import { logger } from "@/kit/logger";
import { generateChatTitle } from "@/jobs";

// Agent replies with several tool steps can take a while.
export const maxDuration = 120;

const body = z.object({ id: z.string(), message: z.unknown() });
const json = (error: string, status: number) => Response.json({ error }, { status });

/**
 * Streams an assistant reply for one persisted chat.
 * The client sends only the new message; history is loaded from the database
 * (see `prepareSendMessagesRequest` in src/app/(app)/chat/[id]/chat-view.tsx).
 */
export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return json("Unauthorized", 401);
  const team = await getActiveTeam();
  if (!team) return json("Create or join a team first.", 403);
  const owner = { organizationId: team.team.id, userId: session.user.id };

  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json("Invalid request body.", 400);

  const { success } = await rateLimit(`chat:${owner.userId}`, aiConfig.chat.rateLimit);
  if (!success) return json("You're sending messages too quickly. Wait a moment and try again.", 429);

  try {
    await ai.usage.assertWithinQuota(owner.organizationId);
  } catch (error) {
    if (error instanceof AiQuotaExceededError) return json(error.message, 402);
    throw error;
  }

  const stored = await chats.find(parsed.data.id, owner);
  if (!stored) return json("Chat not found.", 404);

  let messages: AssistantUIMessage[];
  try {
    // Re-validate stored history plus the new message against the current tool schemas.
    messages = await validateUIMessages<AssistantUIMessage>({
      messages: [...stored.messages, parsed.data.message],
      tools: assistant.tools,
    });
  } catch (error) {
    if (error instanceof TypeValidationError) return json("Invalid message.", 400);
    throw error;
  }

  const result = await assistant.stream({
    prompt: await convertToModelMessages(messages, { tools: assistant.tools }),
    options: {
      ...owner,
      userName: session.user.name,
      teamName: team.team.name,
    },
    onEnd: ({ usage }) => ai.usage.record({ ...owner, feature: "chat" }, usage),
  });

  // Finish generating (and saving) even if the browser disconnects mid-reply.
  void result.consumeStream();

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      tools: assistant.tools,
      originalMessages: messages,
      generateMessageId: createIdGenerator({ prefix: "msg", size: 16 }),
      onEnd: async ({ messages: all }) => {
        await chats.saveMessages(stored.id, owner, all);
        const isFirstExchange = stored.messages.length === 0;
        const firstMessage = all[0] ? messageText(all[0]) : "";
        if (isFirstExchange && firstMessage) {
          await generateChatTitle.dispatch({ chatId: stored.id, ...owner, firstMessage }).catch((error) => {
            logger.warn("[chat] title job failed to dispatch", { error: String(error) });
          });
        }
      },
      onError: (error) => {
        logger.error("[chat] stream error", { error: String(error) });
        return "Something went wrong while generating a reply. Please try again.";
      },
    }),
  });
}
