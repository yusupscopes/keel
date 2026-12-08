import { beforeEach, describe, expect, it, vi } from "vitest";
import "./setup-mocks";

vi.mock("@/listeners", () => ({}));

import { clearListeners, defineEvent, listen } from "@/kit/events";
import { queue } from "@/kit/queue";

describe("events", () => {
  beforeEach(() => clearListeners());

  it("calls inline listeners with the payload", async () => {
    const ev = defineEvent<{ id: string }>("test.happened");
    const fn = vi.fn();
    listen(ev, fn, { name: "a" });
    await ev.emit({ id: "1" });
    expect(fn).toHaveBeenCalledWith({ id: "1" });
  });

  it("isolates a failing listener", async () => {
    const ev = defineEvent<void>("test.isolated");
    const ok = vi.fn();
    listen(ev, () => {
      throw new Error("nope");
    }, { name: "bad" });
    listen(ev, ok, { name: "good" });
    await expect(ev.emit()).resolves.toBeUndefined();
    expect(ok).toHaveBeenCalled();
  });

  it("dispatches queued listeners as jobs", async () => {
    const pushed: { name: string; payload: unknown }[] = [];
    queue.use({ push: async (job, payload) => (pushed.push({ name: job.name, payload }), {}) });
    const ev = defineEvent<{ id: string }>("test.queued");
    const fn = vi.fn();
    listen(ev, fn, { queue: true, name: "later" });
    await ev.emit({ id: "9" });
    expect(fn).not.toHaveBeenCalled();
    expect(pushed).toEqual([{ name: "kit:event-listener", payload: { listenerId: "test.queued:later", payload: { id: "9" } } }]);
  });

  it("does not register the same listener twice", async () => {
    const ev = defineEvent<void>("test.idempotent");
    const fn = vi.fn();
    listen(ev, fn, { name: "x" });
    listen(ev, fn, { name: "x" });
    await ev.emit();
    expect(fn).toHaveBeenCalledOnce();
  });
});
