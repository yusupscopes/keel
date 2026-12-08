/** Code templates used by `pnpm kit make:*`. */
export const camel = (s: string) => s.replace(/[-_\s]+(.)?/g, (_, c) => (c ? c.toUpperCase() : "")).replace(/^./, (c) => c.toLowerCase());
export const pascal = (s: string) => camel(s).replace(/^./, (c) => c.toUpperCase());
export const kebab = (s: string) =>
  s
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/[_\s]+/g, "-")
    .toLowerCase();

export const stubs = {
  job: (name: string) => `import { z } from "zod";
import { defineJob } from "@/kit/queue";

export const ${camel(name)} = defineJob({
  name: "${kebab(name)}",
  schema: z.object({
    // id: z.string(),
  }),
  retries: 3,
  async handle(payload, { attempt }) {
    // Do the work here. Throw to retry.
  },
});
`,

  mail: (name: string) => `import { Text } from "@react-email/components";
import { EmailButton, EmailLayout, paragraph } from "./layout";

/** Usage: await mail.send({ to, subject: "…", react: <${pascal(name)}Email name="…" /> }) */
export default function ${pascal(name)}Email({ name, url }: { name: string; url?: string }) {
  return (
    <EmailLayout preview="${pascal(name)}" heading="Hello, {name}">
      <Text style={paragraph}>Write your message here.</Text>
      {url ? <EmailButton href={url}>Open</EmailButton> : null}
    </EmailLayout>
  );
}
`,

  notification: (name: string) => `import { defineNotification } from "@/kit/notifications";

export const ${camel(name)} = defineNotification<{ message: string }>({
  type: "${kebab(name)}",
  via: ["database", "mail"],
  queue: true,
  toDatabase: (_user, { message }) => ({
    title: "${pascal(name).replace(/([A-Z])/g, " $1").trim()}",
    body: message,
    actionUrl: "/dashboard",
  }),
});
`,

  event: (name: string) =>
    `\nexport const ${camel(name)} = defineEvent<{ id: string }>("${kebab(name).replace(/-/g, ".")}");\n`,

  listener: (event: string, name: string) => `
listen(${camel(event)}, async function ${camel(name)}(payload) {
  // React to ${camel(event)} here.
});
`,
};
