import { simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";

/**
 * AI_PROVIDER=fake: a local model that needs no API key. Replies echo the user's
 * last message; structured output returns a placeholder object that fits the schema.
 * Use it to build UI, run e2e tests and CI. Like MAIL_DRIVER=log, it never calls out.
 */
type Options = Parameters<MockLanguageModelV4["doGenerate"]>[0];
type JsonSchema = { type?: string | string[]; properties?: Record<string, JsonSchema>; required?: string[]; items?: JsonSchema; enum?: unknown[] };

const usage = (input: number, output: number) => ({
  inputTokens: { total: input, noCache: input, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: output, text: output, reasoning: undefined },
});

function lastUserText(prompt: unknown): string {
  const messages = (prompt as Array<{ role: string; content: unknown }>) ?? [];
  const user = [...messages].reverse().find((m) => m.role === "user");
  const parts = Array.isArray(user?.content) ? (user.content as Array<{ type: string; text?: string }>) : [];
  return parts.map((p) => (p.type === "text" ? p.text : "")).join(" ").trim();
}

/** Minimal value that satisfies a JSON schema (strings get a readable placeholder). */
function sample(schema: JsonSchema | undefined): unknown {
  if (!schema) return null;
  if (schema.enum?.length) return schema.enum[0];
  const type = Array.isArray(schema.type) ? schema.type.find((t) => t !== "null") : schema.type;
  switch (type) {
    case "object":
      return Object.fromEntries(Object.entries(schema.properties ?? {}).map(([k, v]) => [k, sample(v)]));
    case "array":
      return [];
    case "string":
      return "Fake AI response";
    case "number":
    case "integer":
      return 0;
    case "boolean":
      return false;
    default:
      return null;
  }
}

function reply(options: Options) {
  const format = (options as { responseFormat?: { type: string; schema?: JsonSchema } }).responseFormat;
  if (format?.type === "json") return JSON.stringify(sample(format.schema));
  const said = lastUserText(options.prompt);
  return [
    `**Fake AI** (no model was called). You said: "${said.slice(0, 500)}"`,
    "",
    "Set `AI_PROVIDER` to `anthropic`, `openai` or `gateway` and add the matching API key in `.env` to talk to a real model.",
  ].join("\n");
}

export function fakeModel() {
  return new MockLanguageModelV4({
    provider: "fake",
    modelId: "fake",
    doGenerate: async (options) => {
      const text = reply(options);
      return {
        content: [{ type: "text", text }],
        finishReason: { unified: "stop", raw: undefined },
        usage: usage(10, Math.ceil(text.length / 4)),
        warnings: [],
      };
    },
    doStream: async (options) => {
      const text = reply(options);
      const words = text.split(/(?<= )/);
      return {
        stream: simulateReadableStream({
          initialDelayInMs: 150,
          chunkDelayInMs: 20,
          chunks: [
            { type: "text-start" as const, id: "t1" },
            ...words.map((delta) => ({ type: "text-delta" as const, id: "t1", delta })),
            { type: "text-end" as const, id: "t1" },
            { type: "finish" as const, finishReason: { unified: "stop" as const, raw: undefined }, usage: usage(10, Math.ceil(text.length / 4)) },
          ],
        }),
      };
    },
  });
}
