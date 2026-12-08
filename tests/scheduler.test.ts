import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/schedule", () => ({}));

import { cache, MemoryStore } from "@/kit/cache";
import { runDueTasks, schedule, ScheduledTask } from "@/kit/scheduler";

describe("ScheduledTask", () => {
  it("builds cron expressions", () => {
    const t = new ScheduledTask("x", async () => {});
    expect(t.daily().expression).toBe("0 0 * * *");
    expect(t.dailyAt("13:05").expression).toBe("5 13 * * *");
    expect(t.everyFiveMinutes().expression).toBe("*/5 * * * *");
  });

  it("knows when it is due", () => {
    const t = new ScheduledTask("x", async () => {}).hourly();
    expect(t.isDue(new Date(2026, 0, 1, 10, 0))).toBe(true);
    expect(t.isDue(new Date(2026, 0, 1, 10, 1))).toBe(false);
  });
});

describe("runDueTasks", () => {
  beforeEach(() => {
    schedule.clear();
    cache.use(new MemoryStore());
  });

  it("runs due tasks exactly once per minute", async () => {
    const due = vi.fn();
    const notDue = vi.fn();
    schedule.call("due", due).everyMinute();
    schedule.call("not-due", notDue).cron("0 0 1 1 *");
    const now = new Date(2026, 5, 15, 12, 30, 10);
    expect(await runDueTasks(now)).toEqual(["due"]);
    expect(await runDueTasks(now)).toEqual([]); // same minute, already claimed
    expect(due).toHaveBeenCalledOnce();
    expect(notDue).not.toHaveBeenCalled();
  });

  it("keeps going when a task throws", async () => {
    const after = vi.fn();
    schedule.call("throws", () => {
      throw new Error("x");
    });
    schedule.call("after", after);
    await runDueTasks(new Date(2026, 5, 15, 12, 31));
    expect(after).toHaveBeenCalled();
  });
});
