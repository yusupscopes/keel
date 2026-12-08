import { logger } from "@/kit/logger";
import type { MailDriver } from "../types";

/** Writes mail to the console. Great for tests and CI. */
export const logDriver: MailDriver = {
  async send(message) {
    logger.info(`[mail] to=${[message.to].flat().join(",")} subject="${message.subject}"`, {
      text: message.text?.slice(0, 500),
    });
    return {};
  },
};
