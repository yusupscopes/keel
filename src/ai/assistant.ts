import { isStepCount, ToolLoopAgent, type InferAgentUIMessage } from "ai";
import { z } from "zod";
import { ai } from "@/kit/ai";
import { aiConfig } from "@/config/ai";
import { assistantTools } from "./tools";

/**
 * The in-app assistant used by /chat. Each request passes who is asking via `options`;
 * `prepareCall` turns that into prompt context and into the context every team-scoped
 * tool receives.
 */
export const assistant = new ToolLoopAgent({
  model: ai.model("default"),
  providerOptions: ai.providerOptions("default"),
  instructions: aiConfig.chat.instructions,
  tools: assistantTools,
  stopWhen: isStepCount(aiConfig.chat.maxSteps),
  // Placeholder: prepareCall replaces it on every call. Empty ids match no team, so it fails safe.
  toolsContext: { listTeamFiles: { organizationId: "", userId: "" } },
  callOptionsSchema: z.object({
    organizationId: z.string(),
    userId: z.string(),
    userName: z.string(),
    teamName: z.string(),
  }),
  prepareCall: ({ options, ...settings }) => {
    const team = { organizationId: options.organizationId, userId: options.userId };
    return {
      ...settings,
      model: ai.model("default"), // resolved per call, so ai.use() fakes in tests apply here too
      instructions: `${settings.instructions}\n\nYou are talking to ${options.userName}, a member of the team "${options.teamName}".`,
      toolsContext: { listTeamFiles: team },
    };
  },
});

/** Typed UI message for useChat and for persisted chats. */
export type AssistantUIMessage = InferAgentUIMessage<typeof assistant>;
