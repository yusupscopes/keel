import type { ReactElement } from "react";
import { render } from "@react-email/render";
import { env } from "@/env";
import { logDriver } from "./drivers/log";
import { smtpDriver } from "./drivers/smtp";
import { resendDriver } from "./drivers/resend";
import type { MailDriver, MailMessage } from "./types";

export type { MailMessage, MailDriver } from "./types";

/**
 * Mail facade.
 *
 *   await mail.send({ to: user.email, subject: "Welcome!", react: <WelcomeEmail name={user.name} /> })
 *   await mail.queue({ ... })   // renders now, sends from the queue worker
 *
 * Driver: MAIL_DRIVER = log | smtp | resend
 */
export type SendMailInput = Omit<MailMessage, "html" | "text"> & {
  react?: ReactElement;
  html?: string;
  text?: string;
};

const g = globalThis as unknown as { __kitMail?: MailDriver };

function driver(): MailDriver {
  if (!g.__kitMail) {
    g.__kitMail =
      env.MAIL_DRIVER === "resend"
        ? resendDriver()
        : env.MAIL_DRIVER === "smtp"
          ? smtpDriver()
          : logDriver;
  }
  return g.__kitMail;
}

/** Render a React Email element to html + plain text. */
export async function renderMail(input: SendMailInput): Promise<MailMessage> {
  const { react, ...rest } = input;
  if (!react) return rest;
  const [html, text] = await Promise.all([render(react), render(react, { plainText: true })]);
  return { ...rest, html, text };
}

export const mail = {
  async send(input: SendMailInput) {
    const message = await renderMail(input);
    return driver().send({ ...message, from: message.from ?? env.MAIL_FROM });
  },

  /** Render now, deliver in the background via the queue. */
  async queue(input: SendMailInput) {
    const message = await renderMail(input);
    const { sendMailJob } = await import("./job");
    await sendMailJob.dispatch(message);
  },

  /** Deliver an already-rendered message (used by the queue job). */
  async sendRaw(message: MailMessage) {
    return driver().send({ ...message, from: message.from ?? env.MAIL_FROM });
  },

  /** Swap the driver (useful in tests: mail.use(fakeDriver)). */
  use(custom: MailDriver) {
    g.__kitMail = custom;
  },
};
