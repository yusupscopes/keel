import { defineJob } from "@/kit/queue";
import { findListener, loadListeners } from "./index";

/** Internal job that runs a queued event listener. */
export const eventListenerJob = defineJob<{ listenerId: string; payload: unknown }>({
  name: "kit:event-listener",
  retries: 3,
  async handle({ listenerId, payload }) {
    await loadListeners();
    const listener = findListener(listenerId);
    if (!listener) throw new Error(`Listener "${listenerId}" not found`);
    await listener.handler(payload);
  },
});
