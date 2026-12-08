import { afterEach, describe, expect, it } from "vitest";
import { inserted } from "./setup-mocks";
import { MockLanguageModelV4 } from "ai/test";
import { z } from "zod";
import { ai, modelId, providerOptions } from "@/kit/ai";
import { aiUsage } from "@/db/schema";

type Generate = ConstructorParameters<typeof MockLanguageModelV4>[0] extends infer O
  ? O extends { doGenerate?: infer G }
    ? G
    : never
  : never;

const usage = (input: number, output: number) => ({
  inputTokens: { total: input, noCache: input, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: output, text: output, reasoning: undefined },
});

/** A fake model that returns the given turns in order (text, or a tool call). */
function fakeModel(turns: Array<{ text: string } | { tool: string; input: unknown }>) {
  const prompts: unknown[] = [];
  let i = 0;
  const doGenerate = (async (options: { prompt: unknown }) => {
    prompts.push(options.prompt);
    const turn = turns[Math.min(i++, turns.length - 1)];
    return "text" in turn
      ? { content: [{ type: "text", text: turn.text }], finishReason: { unified: "stop", raw: undefined }, usage: usage(10, 5), warnings: [] }
      : {
          content: [{ type: "tool-call", toolCallId: `call-${i}`, toolName: turn.tool, input: JSON.stringify(turn.input) }],
          finishReason: { unified: "tool-calls", raw: undefined },
          usage: usage(10, 5),
          warnings: [],
        };
  }) as unknown as Generate;
  return { model: new MockLanguageModelV4({ doGenerate }), prompts };
}

afterEach(() => {
  ai.use(null);
  inserted.length = 0;
});

describe("ai config", () => {
  it("resolves models per alias for the configured provider", () => {
    expect(modelId("default")).toBe("claude-opus-5-5");
    expect(modelId("fast")).toBe("claude-haiku-5-5");
  });

  it("sends effort and refusal fallbacks to Anthropic", () => {
    expect(providerOptions("fast")).toEqual({ anthropic: { effort: "low", fallbacks: "default" } });
  });
});

describe("ai.text / ai.object", () => {
  it("generates text and meters usage against the team", async () => {
    const { model } = fakeModel([{ text: "Hello!" }]);
    ai.use(() => model);
    const { text } = await ai.text({ prompt: "Hi", usage: { organizationId: "org_1", userId: "u_1", feature: "test" } });
    expect(text).toBe("Hello!");
    const row = inserted.find((r) => r.table === aiUsage)?.values as Record<string, unknown>;
    expect(row).toMatchObject({ organizationId: "org_1", userId: "u_1", feature: "test", inputTokens: 10, outputTokens: 5 });
  });

  it("returns schema-validated structured output", async () => {
    const { model } = fakeModel([{ text: '{"title":"Quarterly planning"}' }]);
    ai.use(() => model);
    const { output } = await ai.object({ schema: z.object({ title: z.string() }), prompt: "Title this", alias: "fast" });
    expect(output.title).toBe("Quarterly planning");
    expect(inserted).toHaveLength(0); // no usage context → not metered
  });
});

describe("assistant agent", () => {
  it("adds user context to the instructions and runs tools in a loop", async () => {
    const { model, prompts } = fakeModel([{ tool: "currentTime", input: { timeZone: "Asia/Jakarta" } }, { text: "It is noon." }]);
    ai.use(() => model);
    const { assistant } = await import("@/ai/assistant");
    const result = await assistant.generate({
      prompt: "What time is it in Jakarta?",
      options: { organizationId: "org_1", userId: "u_1", userName: "Ana", teamName: "Acme" },
    });
    expect(result.text).toBe("It is noon.");
    expect(result.steps).toHaveLength(2);
    expect(JSON.stringify(prompts[0])).toContain('You are talking to Ana, a member of the team \\"Acme\\"');
    const toolResult = result.steps[0].toolResults[0];
    expect(toolResult?.toolName).toBe("currentTime");
    expect(JSON.stringify(toolResult?.output)).toContain("Jakarta");
  });
});
