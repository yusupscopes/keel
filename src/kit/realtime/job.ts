import { defineJob } from "@/kit/queue";
import { publishOrThrow } from "./index";

/** Internal job that publishes a broadcast event, so a slow WebSocket server never slows a request. */
export const broadcastJob = defineJob<{ channels: string[]; event: string; data: unknown }>({
  name: "kit:broadcast",
  retries: 2,
  async handle({ channels, event, data }) {
    await publishOrThrow(channels, event, data);
  },
});
