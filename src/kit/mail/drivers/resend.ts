import { Resend } from "resend";
import { env } from "@/env";
import type { MailDriver } from "../types";

export function resendDriver(): MailDriver {
  if (!env.RESEND_API_KEY) throw new Error("RESEND_API_KEY is required for MAIL_DRIVER=resend");
  const client = new Resend(env.RESEND_API_KEY);
  return {
    async send(m) {
      const { data, error } = await client.emails.send({
        from: m.from,
        to: m.to,
        subject: m.subject,
        html: m.html ?? "",
        text: m.text,
        cc: m.cc,
        bcc: m.bcc,
        replyTo: m.replyTo,
        attachments: m.attachments?.map((a) => ({ filename: a.filename, content: a.content })),
      });
      if (error) throw new Error(`Resend: ${error.message}`);
      return { id: data?.id };
    },
  };
}
