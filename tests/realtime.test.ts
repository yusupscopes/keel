import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "./setup-mocks";

vi.mock("@/listeners", () => ({}));
vi.mock("@/channels", () => ({})); // tests register their own channels below

import { clearListeners, defineEvent } from "@/kit/events";
import { defineNotification, notify } from "@/kit/notifications";
import { queue } from "@/kit/queue";
import { syncDriver } from "@/kit/queue/drivers/sync";
import { authorizeSubscription, defineChannel, presenceChannel, privateChannel, realtime, type Published } from "@/kit/realtime";

const ana = { id: "u_ana", name: "Ana", email: "ana@example.test", image: null };
let published: Published[];

beforeEach(() => {
  published = realtime.fake();
  queue.use(syncDriver);
  clearListeners();
});
afterEach(() => realtime.use(null));

describe("channel authorization", () => {
  defineChannel("doc.{docId}", (user, { docId }) => docId === "shared" || docId === `${user.id}-private`);
  defineChannel("room.{roomId}", (user, { roomId }) => (roomId === "vip" ? { name: user.name, badge: "gold" } : true));

  it("signs a private channel the authorizer allows", async () => {
    const result = await authorizeSubscription(ana, "123.456", privateChannel("doc.shared"));
    expect(result).toEqual({ ok: true, auth: { auth: "fake:123.456:private-doc.shared" } });
  });

  it("passes pattern params to the authorizer and denies with 403", async () => {
    expect(await authorizeSubscription(ana, "1.1", privateChannel("doc.u_ana-private"))).toMatchObject({ ok: true });
    expect(await authorizeSubscription(ana, "1.1", privateChannel("doc.someone-else"))).toMatchObject({ ok: false, status: 403 });
  });

  it("denies channels with no matching pattern (404) and public channels (403)", async () => {
    expect(await authorizeSubscription(ana, "1.1", privateChannel("nothing.here"))).toMatchObject({ ok: false, status: 404 });
    expect(await authorizeSubscription(ana, "1.1", "doc.shared")).toMatchObject({ ok: false, status: 403 });
  });

  it("sends name and image as presence info by default", async () => {
    const result = await authorizeSubscription(ana, "1.1", presenceChannel("room.lobby"));
    expect(result.ok && JSON.parse(result.auth.channel_data!)).toEqual({ user_id: "u_ana", user_info: { name: "Ana", image: null } });
  });

  it("lets the authorizer choose presence info", async () => {
    const result = await authorizeSubscription(ana, "1.1", presenceChannel("room.vip"));
    expect(result.ok && JSON.parse(result.auth.channel_data!).user_info).toEqual({ name: "Ana", badge: "gold" });
  });
});

describe("publishing", () => {
  it("publishes to one or many channels", async () => {
    await realtime.publish([realtime.user("u1"), realtime.team("t1")], "thing.happened", { id: 1 }, { except: "9.9" });
    expect(published).toEqual([
      { channels: ["private-user.u1", "private-team.t1"], event: "thing.happened", data: { id: 1 }, options: { except: "9.9" } },
    ]);
  });

  it("never throws when the driver fails", async () => {
    realtime.use({ name: "broken", publish: async () => Promise.reject(new Error("down")), authorize: () => null });
    await expect(realtime.publish("x", "y")).resolves.toBeUndefined();
  });
});

describe("broadcast events", () => {
  it("broadcasts an emitted event through the queue, with `as` and `with`", async () => {
    const shipped = defineEvent<{ orderId: string; userId: string; secret: string }>("order.shipped", {
      broadcast: { on: (e) => realtime.user(e.userId), as: "shipped", with: (e) => ({ orderId: e.orderId }) },
    });
    await shipped.emit({ orderId: "o1", userId: "u1", secret: "not for browsers" });
    expect(published).toEqual([{ channels: ["private-user.u1"], event: "shipped", data: { orderId: "o1" }, options: undefined }]);
  });

  it("skips broadcasting when `on` returns no channels", async () => {
    const ev = defineEvent<{ teamId: string | null }>("maybe", { broadcast: { on: (e) => (e.teamId ? realtime.team(e.teamId) : []) } });
    await ev.emit({ teamId: null });
    expect(published).toHaveLength(0);
  });
});

describe("broadcast notifications", () => {
  it("pushes to the user's channel after the database row is written", async () => {
    const pinged = defineNotification<{ from: string }>({
      type: "pinged",
      via: ["broadcast", "database"],
      toDatabase: (_, d) => ({ title: `${d.from} pinged you`, actionUrl: "/dashboard" }),
    });
    await notify({ id: "u1", email: "u1@example.test", name: "U" }, pinged, { from: "Ana" });
    expect(published).toEqual([
      {
        channels: ["private-user.u1"],
        event: "notification",
        data: { type: "pinged", title: "Ana pinged you", actionUrl: "/dashboard" },
        options: undefined,
      },
    ]);
  });
});
