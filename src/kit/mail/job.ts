import { defineJob } from "@/kit/queue";
import { mail } from "./index";
import type { MailMessage } from "./types";

/** Internal job used by `mail.queue()`. */
export const sendMailJob = defineJob<MailMessage>({
  name: "kit:send-mail",
  retries: 3,
  async handle(message) {
    await mail.sendRaw(message);
  },
});
