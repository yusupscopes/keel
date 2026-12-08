import nodemailer from "nodemailer";
import { env } from "@/env";
import type { MailDriver } from "../types";

/** SMTP driver. In dev it points to Mailpit (http://localhost:8025). */
export function smtpDriver(): MailDriver {
  const transport = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } : undefined,
  });
  return {
    async send(message) {
      const info = await transport.sendMail(message);
      return { id: info.messageId };
    },
  };
}
