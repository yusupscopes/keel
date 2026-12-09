import Pusher from "pusher";
import { env } from "@/env";
import { logger } from "@/kit/logger";
import type { RealtimeDriver } from "../index";

const MAX_CHANNELS_PER_CALL = 100; // Pusher protocol limit
const MAX_PAYLOAD_BYTES = 10_240; // Pusher's default message size limit

/**
 * REALTIME_DRIVER=pusher: any server that speaks the Pusher protocol.
 * Pusher itself (set PUSHER_APP_CLUSTER), or self-hosted Soketi / Reverb (set PUSHER_HOST, PORT, SCHEME).
 */
export function pusherDriver(): RealtimeDriver {
  const { PUSHER_APP_ID: appId, PUSHER_APP_KEY: key, PUSHER_APP_SECRET: secret } = env;
  if (!appId || !key || !secret) {
    throw new Error("REALTIME_DRIVER=pusher needs PUSHER_APP_ID, PUSHER_APP_KEY and PUSHER_APP_SECRET");
  }
  const useTLS = env.PUSHER_SCHEME === "https";
  const client = env.PUSHER_HOST
    ? new Pusher({ appId, key, secret, useTLS, host: env.PUSHER_HOST, port: env.PUSHER_PORT })
    : new Pusher({ appId, key, secret, useTLS: true, cluster: env.PUSHER_APP_CLUSTER });

  return {
    name: "pusher",
    async publish(channels, event, data, options) {
      const size = Buffer.byteLength(JSON.stringify(data ?? {}));
      if (size > MAX_PAYLOAD_BYTES) {
        logger.warn("[realtime] payload is over 10KB and may be rejected; send ids and refetch instead", { event, size });
      }
      for (let i = 0; i < channels.length; i += MAX_CHANNELS_PER_CALL) {
        await client.trigger(channels.slice(i, i + MAX_CHANNELS_PER_CALL), event, data, {
          socket_id: options?.except,
        });
      }
    },
    authorize: (socketId, channel, presence) => client.authorizeChannel(socketId, channel, presence),
  };
}
