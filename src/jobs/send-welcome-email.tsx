import { z } from "zod";
import { defineJob } from "@/kit/queue";
import { mail } from "@/kit/mail";
import { env } from "@/env";
import WelcomeEmail from "@/emails/welcome";

export const sendWelcomeEmail = defineJob({
  name: "send-welcome-email",
  schema: z.object({ email: z.email(), name: z.string() }),
  retries: 3,
  async handle({ email, name }) {
    await mail.send({
      to: email,
      subject: `Welcome to ${env.APP_NAME}!`,
      react: <WelcomeEmail name={name} url={`${env.APP_URL}/dashboard`} />,
    });
  },
});
