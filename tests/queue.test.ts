import { beforeEach, describe, expect, it, vi } from "vitest";
import { inserted } from "./setup-mocks";
import { defineJob, queue } from "@/kit/queue";
import { syncDriver } from "@/kit/queue/drivers/sync";
import { toSeconds } from "@/kit/queue/duration";
import { z } from "zod";

describe("toSeconds", () => {
  it("parses durations", () => {
    expect(toSeconds(15)).toBe(15);
    expect(toSeconds("30s")).toBe(30);
    expect(toSeconds("10m")).toBe(600);
    expect(toSeconds("2h")).toBe(7200);
    expect(toSeconds("1d")).toBe(86400);
    expect(() => toSeconds("soon")).toThrow();
  });
});

describe("defineJob (sync driver)", () => {
  beforeEach(() => {
    queue.use(syncDriver);
    inserted.length = 0;
  });

  it("runs the handler with a validated payload", async () => {
    const handle = vi.fn();
    const job = defineJob({ name: "t-ok", schema: z.object({ n: z.number() }), handle });
    await job.dispatch({ n: 1 });
    expect(handle).toHaveBeenCalledWith({ n: 1 }, expect.objectContaining({ attempt: 1 }));
  });

  it("rejects invalid payloads at dispatch time", async () => {
    const job = defineJob({ name: "t-invalid", schema: z.object({ n: z.number() }), handle: vi.fn() });
    // @ts-expect-error wrong type on purpose
    await expect(job.dispatch({ n: "x" })).rejects.toThrow();
  });

  it("retries, then records the failure and calls failed()", async () => {
    const failed = vi.fn();
    let calls = 0;
    const job = defineJob({
      name: "t-fail",
      retries: 2,
      handle: () => {
        calls++;
        throw new Error("boom");
      },
      failed,
    });
    await job.dispatch(undefined);
    expect(calls).toBe(3);
    expect(failed).toHaveBeenCalledOnce();
    expect(inserted).toHaveLength(1);
    expect(inserted[0].values).toMatchObject({ name: "t-fail", attempts: 3 });
  });

  it("succeeds on a later attempt", async () => {
    let calls = 0;
    const job = defineJob({
      name: "t-flaky",
      retries: 3,
      handle: () => {
        if (++calls < 2) throw new Error("flaky");
      },
    });
    await job.dispatch(undefined);
    expect(calls).toBe(2);
    expect(inserted).toHaveLength(0);
  });

  it("uses a swapped driver", async () => {
    const pushed: unknown[] = [];
    queue.use({ push: async (job, payload, opts) => (pushed.push({ name: job.name, payload, opts }), { id: "1" }) });
    const job = defineJob<{ a: number }>({ name: "t-fake", handle: vi.fn() });
    await job.dispatch({ a: 1 }, { delay: "5m" });
    expect(pushed).toEqual([{ name: "t-fake", payload: { a: 1 }, opts: { delay: "5m" } }]);
  });
});
