"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, isReasoningUIPart, isTextUIPart, isToolUIPart } from "ai";
import { useState } from "react";
import { TrashIcon } from "lucide-react";
import type { AssistantUIMessage } from "@/ai/assistant";
import {
  Conversation,
  ConversationContent,
  ConversationEmptyState,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputBody,
  PromptInputFooter,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputTools,
  type PromptInputMessage,
} from "@/components/ai-elements/prompt-input";
import { Reasoning, ReasoningContent, ReasoningTrigger } from "@/components/ai-elements/reasoning";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { Suggestion, Suggestions } from "@/components/ai-elements/suggestion";
import { Tool, ToolContent, ToolHeader, ToolInput, ToolOutput } from "@/components/ai-elements/tool";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useEvent } from "@/kit/realtime/client";
import { deleteChat } from "../actions";

type Props = {
  id: string;
  title: string;
  /** The user's realtime channel; the title job announces the new title on it. */
  userChannel: string;
  initialMessages: AssistantUIMessage[];
  suggestions: string[];
};

export function ChatView({ id, title: initialTitle, userChannel, initialMessages, suggestions }: Props) {
  const [input, setInput] = useState("");
  const [title, setTitle] = useState(initialTitle);
  useEvent<{ chatId: string; title: string }>(userChannel, "chat.renamed", (e) => {
    if (e.chatId === id) setTitle(e.title);
  });
  const { messages, sendMessage, status, stop, error } = useChat<AssistantUIMessage>({
    id,
    messages: initialMessages,
    transport: new DefaultChatTransport({
      api: "/api/chat",
      // History lives in the database; send only the new message.
      prepareSendMessagesRequest: ({ messages, id }) => ({ body: { id, message: messages.at(-1) } }),
    }),
  });

  const submit = (message: PromptInputMessage) => {
    const text = message.text.trim();
    if (!text || status === "streaming" || status === "submitted") return;
    sendMessage({ text });
    setInput("");
  };

  return (
    <div className="flex h-[calc(100dvh-9rem)] flex-col">
      <div className="mb-3 flex items-center justify-between gap-4">
        <h1 className="truncate text-lg font-semibold">{title}</h1>
        <form action={deleteChat.bind(null, id)}>
          <Button type="submit" variant="ghost" size="sm" aria-label="Delete chat">
            <TrashIcon className="size-4" />
          </Button>
        </form>
      </div>

      <Conversation className="min-h-0 flex-1 rounded-lg border">
        <ConversationContent>
          {messages.length === 0 ? (
            <ConversationEmptyState title="Ask the assistant" description="It can read your team's data through tools." />
          ) : (
            messages.map((message) => (
              <Message key={message.id} from={message.role}>
                <MessageContent>
                  {message.parts.map((part, i) => {
                    const key = `${message.id}-${i}`;
                    if (isTextUIPart(part)) return <MessageResponse key={key}>{part.text}</MessageResponse>;
                    if (isReasoningUIPart(part))
                      return (
                        <Reasoning key={key} isStreaming={part.state === "streaming"}>
                          <ReasoningTrigger />
                          <ReasoningContent>{part.text}</ReasoningContent>
                        </Reasoning>
                      );
                    if (isToolUIPart(part))
                      return (
                        <Tool key={key}>
                          {part.type === "dynamic-tool" ? (
                            <ToolHeader type={part.type} state={part.state} toolName={part.toolName} />
                          ) : (
                            <ToolHeader type={part.type} state={part.state} />
                          )}
                          <ToolContent>
                            <ToolInput input={part.input} />
                            <ToolOutput output={part.output} errorText={part.errorText} />
                          </ToolContent>
                        </Tool>
                      );
                    return null;
                  })}
                </MessageContent>
              </Message>
            ))
          )}
          {status === "submitted" && <Shimmer className="text-sm">Thinking…</Shimmer>}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>

      {error && (
        <Alert variant="destructive" className="mt-3">
          <AlertDescription>{readableError(error)}</AlertDescription>
        </Alert>
      )}

      {messages.length === 0 && suggestions.length > 0 && (
        <Suggestions className="mt-3">
          {suggestions.map((s) => (
            <Suggestion key={s} suggestion={s} onClick={(text) => sendMessage({ text })} />
          ))}
        </Suggestions>
      )}

      <PromptInput onSubmit={submit} className="mt-3">
        <PromptInputBody>
          <PromptInputTextarea value={input} onChange={(e) => setInput(e.currentTarget.value)} placeholder="Message the assistant…" />
        </PromptInputBody>
        <PromptInputFooter>
          <PromptInputTools />
          <PromptInputSubmit status={status} onStop={stop} disabled={!input.trim() && status === "ready"} />
        </PromptInputFooter>
      </PromptInput>
    </div>
  );
}

/** /api/chat returns `{ error }` JSON for auth, rate-limit and quota failures. */
function readableError(error: Error) {
  try {
    return (JSON.parse(error.message) as { error?: string }).error ?? error.message;
  } catch {
    return error.message || "Something went wrong.";
  }
}
