import { logger } from "@/kit/logger";
import { privateChannel, presenceChannel } from "./channels";

/**
 * Realtime (broadcasting), like Laravel's: the server publishes events to channels,
 * and browsers subscribed to those channels receive them over a WebSocket.
 *
 *   await realtime.publish(privateChannel(`user.${user.id}`), "export.ready", { url })
 *
 *   // or broadcast a domain event every time it's emitted (src/events):
 *   defineEvent<{ fileId: string; organizationId: string }>("file.uploaded", {
 *     broadcast: { on: (e) => privateChannel(`team.${e.organizationId}`) },
 *   })
 *
 * Who may listen to a private or presence channel is decided in src/channels.ts.
 * In the browser, use the hooks from "@/kit/realtime/client".
 */
export { privateChannel, presenceChannel, publicChannel, type PresenceMember } from "./channels";

export type PublishOptions = {
  /** Socket id of the browser that caused this, so it doesn't receive its own update. */
  except?: string;
};

export type ChannelAuth = { auth: string; channel_data?: string };
export type PresenceData = { user_id: string; user_info?: Record<string, unknown> };

export type RealtimeDriver = {
  name: string;
  publish(channels: string[], event: string, data: unknown, options?: PublishOptions): Promise<void>;
  /** Sign a subscription. Returns null when the driver can't accept subscriptions (log). */
  authorize(socketId: string, channel: string, presence?: PresenceData): ChannelAuth | null;
};

const g = globalThis as unknown as {
  __kitRealtime?: RealtimeDriver;
  __kitChannels?: Map<string, ChannelDefinition>;
};

async function driver(): Promise<RealtimeDriver> {
  if (g.__kitRealtime) return g.__kitRealtime;
  const { env } = await import("@/env");
  if (env.REALTIME_DRIVER === "pusher") {
    const { pusherDriver } = await import("./drivers/pusher");
    g.__kitRealtime = pusherDriver();
  } else {
    const { logDriver } = await import("./drivers/log");
    g.__kitRealtime = logDriver;
  }
  return g.__kitRealtime;
}

/* ------------------------------ channel authorization ----------------------------- */

/** The signed-in user asking to subscribe. */
export type ChannelUser = { id: string; name: string; email: string; image?: string | null };

/**
 * Return false to deny. Return true to allow. On a presence channel, return an object
 * to choose what other members see about this user (default: name and image).
 */
export type ChannelAuthorizer = (
  user: ChannelUser,
  params: Record<string, string>,
) => boolean | Record<string, unknown> | Promise<boolean | Record<string, unknown>>;

type ChannelDefinition = { pattern: string; regex: RegExp; keys: string[]; authorize: ChannelAuthorizer };

const channels = (g.__kitChannels ??= new Map<string, ChannelDefinition>());

/**
 * Register who may listen to a channel, like Laravel's routes/channels.php.
 * The pattern omits the "private-"/"presence-" prefix and covers both kinds.
 *
 *   defineChannel("user.{userId}", (user, { userId }) => user.id === userId)
 */
export function defineChannel(pattern: string, authorize: ChannelAuthorizer) {
  const keys: string[] = [];
  const source = pattern
    .split(/(\{\w+\})/)
    .map((part) => {
      const m = part.match(/^\{(\w+)\}$/);
      if (m) {
        keys.push(m[1]);
        return "([^.]+)";
      }
      return part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    })
    .join("");
  channels.set(pattern, { pattern, regex: new RegExp(`^${source}$`), keys, authorize });
}

let loaded: Promise<unknown> | null = null;
function loadChannels() {
  loaded ??= import("@/channels");
  return loaded;
}

export type AuthorizeResult =
  | { ok: true; auth: ChannelAuth }
  | { ok: false; status: 403 | 404 | 503; reason: string };

/** Used by /api/broadcasting/auth. Checks src/channels.ts, then signs the subscription. */
export async function authorizeSubscription(
  user: ChannelUser,
  socketId: string,
  channelName: string,
): Promise<AuthorizeResult> {
  await loadChannels();
  const presence = channelName.startsWith("presence-");
  const name = channelName.replace(/^(private|presence)-/, "");
  if (name === channelName) return { ok: false, status: 403, reason: "Public channels need no authorization." };

  for (const def of channels.values()) {
    const m = name.match(def.regex);
    if (!m) continue;
    const params = Object.fromEntries(def.keys.map((k, i) => [k, m[i + 1]]));
    let allowed: Awaited<ReturnType<ChannelAuthorizer>>;
    try {
      allowed = await def.authorize(user, params);
    } catch (error) {
      logger.error("[realtime] channel authorizer threw", { channel: def.pattern, error: String(error) });
      allowed = false;
    }
    if (!allowed) return { ok: false, status: 403, reason: "Forbidden" };

    const presenceData: PresenceData | undefined = presence
      ? { user_id: user.id, user_info: typeof allowed === "object" ? allowed : { name: user.name, image: user.image ?? null } }
      : undefined;
    const auth = (await driver()).authorize(socketId, channelName, presenceData);
    if (!auth) return { ok: false, status: 503, reason: `REALTIME_DRIVER=${(await driver()).name} doesn't accept subscriptions.` };
    return { ok: true, auth };
  }
  return { ok: false, status: 404, reason: `No channel in src/channels.ts matches "${name}".` };
}

/* ------------------------------------ facade ------------------------------------ */

/** Publish and let errors propagate (the queued broadcast job uses this so it can retry). */
export async function publishOrThrow(channels: string[], event: string, data: unknown, options?: PublishOptions) {
  await (await driver()).publish(channels, event, data, options);
}

export type Published = { channels: string[]; event: string; data: unknown; options?: PublishOptions };

export const realtime = {
  /** Send an event to everyone subscribed to the channel(s). Never throws: a dropped update must not fail the request. */
  async publish(channel: string | string[], event: string, data: unknown = {}, options?: PublishOptions) {
    const list = [channel].flat().filter(Boolean);
    if (list.length === 0) return;
    try {
      await publishOrThrow(list, event, data, options);
    } catch (error) {
      logger.error("[realtime] publish failed", { event, channels: list, error: String(error) });
    }
  },

  /** Swap the driver (tests, or your own provider). `null` restores the configured one. */
  use(next: RealtimeDriver | null) {
    g.__kitRealtime = next ?? undefined;
  },

  /** Record everything published instead of sending it. Returns the list to assert on. */
  fake() {
    const published: Published[] = [];
    g.__kitRealtime = {
      name: "fake",
      async publish(channels, event, data, options) {
        published.push({ channels, event, data, options });
      },
      authorize: (socketId, channel, presence) => ({
        auth: `fake:${socketId}:${channel}`,
        ...(presence ? { channel_data: JSON.stringify(presence) } : {}),
      }),
    };
    return published;
  },

  /** Channels for the common cases. */
  user: (userId: string) => privateChannel(`user.${userId}`),
  team: (teamId: string) => privateChannel(`team.${teamId}`),
  teamPresence: (teamId: string) => presenceChannel(`team.${teamId}`),
};
