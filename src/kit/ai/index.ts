import { createAnthropic, type AnthropicLanguageModelOptions } from "@ai-sdk/anthropic";
import { createOpenAI } from "@ai-sdk/openai";
import { createGateway, generateText, Output, type LanguageModel, type LanguageModelUsage } from "ai";
import type { z } from "zod";
import { and, eq, gte, sql } from "drizzle-orm";
import { env } from "@/env";
import { db } from "@/db";
import { aiUsage } from "@/db/schema";
import { aiConfig } from "@/config/ai";
import { getPlanById } from "@/config/plans";
import { logger } from "@/kit/logger";
import { fakeModel } from "./fake";

/**
 * AI battery: one place to pick the provider and model, plus usage metering.
 *
 *   const { text } = await ai.text({ prompt: "Summarize…", usage: { organizationId, feature: "summary" } })
 *   const { output } = await ai.object({ schema, prompt, alias: "fast" })
 *
 * For streaming chat and agents, use the AI SDK directly with `ai.model()` and
 * `ai.providerOptions()` (see src/ai/assistant.ts and src/app/api/chat/route.ts).
 */
export type AiProvider = "fake" | "anthropic" | "openai" | "gateway";
export type ModelAlias = "default" | "fast";
type ProviderOptions = NonNullable<Parameters<typeof generateText>[0]["providerOptions"]>;

/** Who to bill a model call to. `feature` groups usage in reports, e.g. "chat" or "summary". */
export type UsageContext = { organizationId?: string | null; userId?: string | null; feature: string };

const g = globalThis as unknown as { __kitAiModel?: (alias: ModelAlias) => LanguageModel };

/** Resolved model id for an alias, after AI_MODEL / AI_MODEL_FAST overrides. */
export function modelId(alias: ModelAlias = "default") {
  const override = alias === "fast" ? env.AI_MODEL_FAST : env.AI_MODEL;
  return override ?? aiConfig.models[env.AI_PROVIDER][alias];
}

/** The language model for an alias on the configured provider. */
export function model(alias: ModelAlias = "default"): LanguageModel {
  if (g.__kitAiModel) return g.__kitAiModel(alias);
  const id = modelId(alias);
  switch (env.AI_PROVIDER) {
    case "fake":
      if (env.NODE_ENV === "production") logger.warn("[ai] AI_PROVIDER=fake in production: no model is called");
      return fakeModel();
    case "anthropic":
      return createAnthropic({ apiKey: env.ANTHROPIC_API_KEY })(id);
    case "openai":
      return createOpenAI({ apiKey: env.OPENAI_API_KEY })(id);
    case "gateway":
      return createGateway({ apiKey: env.AI_GATEWAY_API_KEY })(id);
  }
}

/**
 * Provider options to pass with every call. On Anthropic: effort per alias, and
 * server-side refusal fallbacks so a declined turn is retried on a fallback model.
 */
export function providerOptions(alias: ModelAlias = "default"): ProviderOptions {
  if (env.AI_PROVIDER !== "anthropic") return {};
  return {
    anthropic: {
      effort: aiConfig.effort[alias],
      fallbacks: "default",
    } satisfies AnthropicLanguageModelOptions,
  };
}

export class AiQuotaExceededError extends Error {
  constructor(public readonly limit: number) {
    super("Your team has used its AI allowance for this month. Upgrade your plan or try again next month.");
  }
}

const startOfMonth = () => {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
};

export const usage = {
  /** Record one model call. Never throws: metering must not break the feature. */
  async record(ctx: UsageContext, u: LanguageModelUsage, modelName = modelId()) {
    try {
      await db.insert(aiUsage).values({
        organizationId: ctx.organizationId ?? null,
        userId: ctx.userId ?? null,
        feature: ctx.feature,
        model: modelName,
        inputTokens: u.inputTokens ?? 0,
        outputTokens: u.outputTokens ?? 0,
        reasoningTokens: u.outputTokenDetails?.reasoningTokens ?? 0,
        cachedInputTokens: u.inputTokenDetails?.cacheReadTokens ?? 0,
      });
    } catch (error) {
      logger.error("[ai] failed to record usage", { error: String(error), feature: ctx.feature });
    }
  },

  /** Input + output tokens a team has used since the start of the month (UTC). */
  async monthToDate(organizationId: string) {
    const [row] = await db
      .select({ total: sql<number>`coalesce(sum(${aiUsage.inputTokens} + ${aiUsage.outputTokens}), 0)::int` })
      .from(aiUsage)
      .where(and(eq(aiUsage.organizationId, organizationId), gte(aiUsage.createdAt, startOfMonth())));
    return row?.total ?? 0;
  },

  /** Throws AiQuotaExceededError when the team is over its plan's monthly token allowance. */
  async assertWithinQuota(organizationId: string) {
    const { billing } = await import("@/kit/billing");
    const plan = await billing.plan(organizationId).catch(() => getPlanById("free"));
    const limit = plan.limits.aiTokensPerMonth;
    if (limit === Infinity) return;
    if ((await usage.monthToDate(organizationId)) >= limit) throw new AiQuotaExceededError(limit);
  },
};

type CallOptions = {
  prompt: string;
  system?: string;
  alias?: ModelAlias;
  /** When set, the call is metered against this team/user. */
  usage?: UsageContext;
};

export const ai = {
  model,
  modelId,
  providerOptions,
  usage,

  /** One-shot text generation. */
  async text({ prompt, system, alias = "default", usage: ctx }: CallOptions) {
    const result = await generateText({
      model: model(alias),
      system,
      prompt,
      providerOptions: providerOptions(alias),
    });
    if (ctx) await usage.record(ctx, result.usage, modelId(alias));
    return result;
  },

  /** Structured output validated against a Zod schema. */
  async object<T>({ schema, prompt, system, alias = "default", usage: ctx }: CallOptions & { schema: z.ZodType<T> }) {
    const result = await generateText({
      model: model(alias),
      system,
      prompt,
      output: Output.object({ schema }),
      providerOptions: providerOptions(alias),
    });
    if (ctx) await usage.record(ctx, result.usage, modelId(alias));
    return result;
  },

  /** Swap the model factory (tests: `ai.use(() => new MockLanguageModelV4({...}))`). */
  use(factory: ((alias: ModelAlias) => LanguageModel) | null) {
    g.__kitAiModel = factory ?? undefined;
  },
};
