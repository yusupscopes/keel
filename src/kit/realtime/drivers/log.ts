import { logger } from "@/kit/logger";
import type { RealtimeDriver } from "../index";

/** REALTIME_DRIVER=log: nothing is sent; each publish is logged. Browsers get no live updates. */
export const logDriver: RealtimeDriver = {
  name: "log",
  async publish(channels, event, data) {
    logger.debug("[realtime] publish (log driver)", { channels, event, data });
  },
  authorize: () => null,
};
