import type { AiProvider } from "@/kit/ai";

/**
 * AI configuration. Pick the provider with AI_PROVIDER in .env; override a model
 * per environment with AI_MODEL / AI_MODEL_FAST.
 *
 * - "default": the model for chat and anything quality-sensitive
 * - "fast":    cheap, quick work such as titles, tagging and classification
 */
export const aiConfig = {
  models: {
    fake: { default: "fake", fast: "fake" }, // local echo model, no API key needed
    anthropic: { default: "claude-opus-5-5", fast: "claude-haiku-5-5" },
    // Vercel AI Gateway uses "provider/model" ids: https://ai-gateway.vercel.sh/v1/models
    gateway: { default: "anthropic/claude-opus-5.5", fast: "anthropic/claude-haiku-5.5" },
    // Set AI_MODEL_FAST to a smaller OpenAI model if you use one.
    openai: { default: "gpt-6.2-astra", fast: "gpt-6.2-astra" },
  } satisfies Record<AiProvider, { default: string; fast: string }>,

  /** Anthropic effort per alias (low | medium | high | xhigh | max). Ignored by other providers. */
  effort: { default: "medium", fast: "low" },

  chat: {
    /** Max model calls (text or tool steps) per assistant reply. */
    maxSteps: 8,
    /** Per-user throttle for /api/chat. */
    rateLimit: { max: 20, windowSeconds: 60 },
    instructions: [
      "You are the in-app assistant for this product.",
      "Be concise and concrete. Use Markdown for structure and code.",
      "Use the available tools when they can answer from the team's real data, and say when you don't know.",
    ].join("\n"),
    suggestions: ["What files has my team uploaded?", "What time is it in Jakarta?", "Draft a short welcome message for a new teammate"],
  },
} as const;
