import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cache, MemoryStore } from "@/kit/cache";
import { rateLimit } from "@/kit/rate-limit";

describe("cache (memory)", () => {
  beforeEach(() => cache.use(new MemoryStore()));
  afterEach(() => vi.useRealTimers());

  it("gets, sets and forgets", async () => {
    await cache.set("a", { x: 1 });
    expect(await cache.get("a")).toEqual({ x: 1 });
    await cache.forget("a");
    expect(await cache.get("a")).toBeNull();
  });

  it("expires values", async () => {
    vi.useFakeTimers();
    await cache.set("t", 1, 10);
    vi.advanceTimersByTime(11_000);
    expect(await cache.get("t")).toBeNull();
  });

  it("remembers computed values", async () => {
    const fn = vi.fn(async () => 42);
    expect(await cache.remember("r", 60, fn)).toBe(42);
    expect(await cache.remember("r", 60, fn)).toBe(42);
    expect(fn).toHaveBeenCalledOnce();
  });

  it("increments counters", async () => {
    expect(await cache.increment("c")).toBe(1);
    expect(await cache.increment("c", 2)).toBe(3);
  });
});

describe("rateLimit", () => {
  beforeEach(() => cache.use(new MemoryStore()));

  it("allows up to max requests per window", async () => {
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await rateLimit("k", { max: 3, windowSeconds: 60 }));
    expect(results.map((r) => r.success)).toEqual([true, true, true, false]);
    expect(results[3].remaining).toBe(0);
  });
});
