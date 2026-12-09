# Keel recipes

Copy-paste starting points that follow the codebase conventions. Replace `project`/`Project`
with your resource. Each recipe ends with what to run to verify it.

## 1. A team-scoped CRUD feature (table → page → actions → nav)

**Generate it first:** `pnpm keel make:resource project name:string` writes everything below (plus
edit pages, pagination, live refresh and a test) and wires up the permission, nav and proxy. Then run
`pnpm db:generate && pnpm db:migrate`. The steps below show what the pieces are, for when you need
to write or change one by hand.

**a. Table**: `src/db/schema/projects.ts`

```ts
import { index, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { organization, user } from "./auth";

export const project = pgTable(
  "project",
  {
    id: text().primaryKey().$defaultFn(() => crypto.randomUUID()),
    organizationId: text().notNull().references(() => organization.id, { onDelete: "cascade" }),
    createdById: text().references(() => user.id, { onDelete: "set null" }),
    name: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("project_org_idx").on(t.organizationId)],
);
```

Add `export * from "./projects";` to `src/db/schema/index.ts`, then run:

```bash
pnpm db:generate && pnpm db:migrate
```

**b. Permission**: `src/auth/permissions.ts` already declares `project: ["create", "update", "delete"]`.
For a new resource, add it to `statement` and grant it to `member`, `admin` and `owner` below.

**c. Actions**: `src/app/(app)/projects/actions.ts`

```ts
"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { project } from "@/db/schema";
import { authorize, ForbiddenError, requireTeam } from "@/auth/session";
import { audit } from "@/kit/audit";

const schema = z.object({ name: z.string().trim().min(1, "Name is required").max(100) });

export async function createProject(_: unknown, formData: FormData) {
  const { user, team } = await requireTeam();
  try {
    await authorize({ project: ["create"] });
  } catch (e) {
    if (e instanceof ForbiddenError) return { error: e.message };
    throw e;
  }
  const parsed = schema.safeParse({ name: formData.get("name") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const [row] = await db
    .insert(project)
    .values({ organizationId: team.id, createdById: user.id, name: parsed.data.name })
    .returning();
  await audit.log("project.created", {
    actorId: user.id,
    organizationId: team.id,
    subject: { type: "project", id: row.id },
  });
  revalidatePath("/projects");
  return { ok: true as const };
}

export async function deleteProject(id: string) {
  const { user, team } = await requireTeam();
  await authorize({ project: ["delete"] });
  // Always scope by team: never trust an id from the client on its own.
  const [row] = await db
    .delete(project)
    .where(and(eq(project.id, id), eq(project.organizationId, team.id)))
    .returning();
  if (row) await audit.log("project.deleted", { actorId: user.id, organizationId: team.id, subject: { type: "project", id } });
  revalidatePath("/projects");
}
```

**d. Form**: `src/app/(app)/projects/create-form.tsx`

```tsx
"use client";

import { useActionState, useEffect, useRef } from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/app/submit-button";
import { createProject } from "./actions";

export function CreateProjectForm() {
  const [state, action] = useActionState(createProject, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.error) toast.error(state.error);
    if (state?.ok) {
      toast.success("Project created");
      ref.current?.reset();
    }
  }, [state]);
  return (
    <form ref={ref} action={action} className="flex gap-2">
      <Input name="name" placeholder="Project name" className="max-w-xs" required />
      <SubmitButton>Create</SubmitButton>
    </form>
  );
}
```

**e. Page**: `src/app/(app)/projects/page.tsx` and `loading.tsx`

```tsx
import type { Metadata } from "next";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { project } from "@/db/schema";
import { can, requireTeam } from "@/auth/session";
import { PageHeader } from "@/components/app/page-header";
import { SubmitButton } from "@/components/app/submit-button";
import { Card } from "@/components/ui/card";
import { deleteProject } from "./actions";
import { CreateProjectForm } from "./create-form";

export const metadata: Metadata = { title: "Projects" };

export default async function ProjectsPage() {
  const { team } = await requireTeam();
  const [projects, canDelete] = await Promise.all([
    db.select().from(project).where(eq(project.organizationId, team.id)).orderBy(desc(project.createdAt)),
    can({ project: ["delete"] }),
  ]);
  return (
    <>
      <PageHeader title="Projects" description="Projects owned by your team." />
      <Card className="mb-6 p-4">
        <CreateProjectForm />
      </Card>
      <Card className="divide-y p-0">
        {projects.length === 0 && <p className="text-muted-foreground p-6 text-center text-sm">No projects yet.</p>}
        {projects.map((p) => (
          <div key={p.id} className="flex items-center justify-between p-4">
            <span className="font-medium">{p.name}</span>
            {canDelete && (
              <form action={deleteProject.bind(null, p.id)}>
                <SubmitButton variant="ghost" size="sm">Delete</SubmitButton>
              </form>
            )}
          </div>
        ))}
      </Card>
    </>
  );
}
```

```ts
// src/app/(app)/projects/loading.tsx
export { default } from "@/components/app/loading";
```

**f. Nav**: add `{ href: "/projects", label: "Projects", icon: FolderKanbanIcon }` to the
items in `src/components/app/nav.tsx`, and import the icon from `lucide-react`.

**Verify**: `pnpm typecheck && pnpm lint && pnpm build`, then open `/projects` as the seeded admin.

## 2. Send an email in the background when something happens

```bash
pnpm keel make:mail project-created         # src/emails/project-created.tsx
pnpm keel make:event project-created        # appends projectCreated to src/events/index.ts
pnpm keel make:listener project-created email-owner
```

Set the event payload type to ids only, e.g. `defineEvent<{ projectId: string; userId: string }>("project.created")`. Then:

```tsx
// src/listeners/index.ts (the generated stub, filled in)
listen(projectCreated, async function emailOwner({ projectId, userId }) {
  const [owner] = await db.select().from(user).where(eq(user.id, userId));
  await mail.queue({
    to: owner.email,
    subject: "Your project is ready",
    react: <ProjectCreatedEmail name={owner.name} url={`${env.APP_URL}/projects`} />,
  });
}, { queue: true, name: "email-owner-on-project-created" });
```

> JSX in `src/listeners/index.ts` requires renaming it to `.tsx`. Otherwise, move the mail into a
> job (`src/jobs/*.tsx`, see `send-welcome-email.tsx`) and dispatch the job from the listener.

Emit it from the action: `await projectCreated.emit({ projectId: row.id, userId: user.id });`

**Verify**: with `MAIL_DRIVER=smtp`, the email shows up in Mailpit. With `QUEUE_DRIVER=redis`,
run `pnpm dev:all` and watch the worker log.

## 3. Notify a user (bell and/or email)

```bash
pnpm keel make:notification project-shared
```

```ts
// src/notifications/project-shared.ts
export const projectShared = defineNotification<{ projectName: string; by: string }>({
  type: "project-shared",
  via: ["database", "mail"],
  queue: true,
  toDatabase: (_user, { projectName, by }) => ({
    title: `${by} shared “${projectName}” with you`,
    actionUrl: "/projects",
  }),
});

// anywhere on the server
await notify({ id: u.id, email: u.email, name: u.name }, projectShared, { projectName, by: me.name });
```

## 4. A scheduled job (daily digest)

```bash
pnpm keel make:job send-daily-digest
```

```ts
// src/schedule.ts
import { sendDailyDigest } from "@/jobs";
schedule.job(sendDailyDigest, {}).dailyAt("08:00").timezone("Asia/Jakarta").withoutOverlapping();
```

**Verify**: run `pnpm keel schedule:list`, then `pnpm keel schedule:test send-daily-digest`.

## 5. Upload a file (e.g. a project logo)

```ts
"use server";
const upload = formData.get("logo");
if (!(upload instanceof File) || upload.size === 0) return { error: "Choose a file." };
if (upload.size > 2 * 1024 * 1024) return { error: "Max 2 MB." };
if (!upload.type.startsWith("image/")) return { error: "Images only." };
const key = await storage.putFile(`teams/${team.id}/logos`, upload, { visibility: "public" });
await db.update(project).set({ logoKey: key }).where(and(eq(project.id, id), eq(project.organizationId, team.id)));
// render with storage.url(key); private files use: await storage.temporaryUrl(key, 600)
```

## 6. Gate a feature by plan

```ts
import { billing } from "@/kit/billing";
const plan = await billing.plan(team.id);                // from src/config/plans.ts
const count = await db.$count(project, eq(project.organizationId, team.id));
if (count >= plan.limits.projects) return { error: "Upgrade to create more projects." };
```

Add the new limit (`projects`) to the `limits` type and to every plan in `src/config/plans.ts`.

## 7. Rate-limit an action

```ts
const { success } = await rateLimit(`invite:${user.id}`, { max: 10, windowSeconds: 3600 });
if (!success) return { error: "Too many invites. Try again later." };
```

## 8. Test kit-level logic with fakes

```ts
// tests/project-created.test.ts
import { describe, expect, it } from "vitest";
import "./setup-mocks";                      // in-memory db.insert, so no Postgres is needed
import { mail } from "@/kit/mail";
import { queue } from "@/kit/queue";
import { syncDriver } from "@/kit/queue/drivers/sync";

describe("project created", () => {
  it("emails the owner", async () => {
    const sent: { to: unknown; subject: string }[] = [];
    mail.use({ send: async (m) => { sent.push(m); return {}; } });
    queue.use(syncDriver);
    // ...call your job/listener here...
    expect(sent[0]?.subject).toMatch(/ready/);
  });
});
```

Tests run with `MAIL_DRIVER=log`, `QUEUE_DRIVER=sync`, `CACHE_DRIVER=memory` and `STORAGE_DRIVER=local` (see `vitest.config.ts`).

## 9. Realtime: make a list live for the whole team

```ts
// src/events/index.ts: broadcast the event the action already emits
export const projectCreated = defineEvent<{ projectId: string; organizationId: string }>("project.created", {
  broadcast: { on: (e) => realtime.team(e.organizationId), with: (e) => ({ projectId: e.projectId }) },
});
```

```tsx
// src/app/(app)/projects/page.tsx (server component)
<LiveRefresh channel={realtime.team(team.id)} events={["project.created", "project.deleted"]} />
```

For a one-off update without an event, call `realtime.publish(realtime.team(team.id), "project.deleted", { projectId })`
in the action. For a new kind of channel (say `project.{id}`), add a `defineChannel` rule to `src/channels.ts`.
To tell one user a job finished, publish to `realtime.user(userId)` from the job and handle it with `useEvent`.

## 10. AI: structured output in a job

```ts
// src/jobs/summarize-ticket.ts  (pnpm keel make:job summarize-ticket)
export const summarizeTicket = defineJob({
  name: "summarize-ticket",
  schema: z.object({ ticketId: z.string(), organizationId: z.string() }),
  async handle({ ticketId, organizationId }) {
    const t = await db.query.ticket.findFirst({ where: eq(ticket.id, ticketId) });
    if (!t) return;
    await ai.usage.assertWithinQuota(organizationId);
    const { output } = await ai.object({
      alias: "fast",
      schema: z.object({ summary: z.string(), priority: z.enum(["low", "normal", "urgent"]) }),
      prompt: `Summarize and prioritize this support ticket:\n\n${t.body}`,
      usage: { organizationId, feature: "ticket-summary" },
    });
    await db.update(ticket).set(output).where(eq(ticket.id, ticketId));
  },
});
```

## 11. AI: give the assistant a new tool

1. Add a `tool({ description, inputSchema, contextSchema: teamContext, execute })` to `src/ai/tools.ts`; read the team from `context`, never from `input`. Check `can(...)` before writes.
2. Add it to `assistantTools`.
3. If it declares `contextSchema`, add `<name>: team` to `toolsContext` in `prepareCall` and to the placeholder `toolsContext` in `src/ai/assistant.ts`.
4. Optional custom UI: branch on `part.type === "tool-<name>"` in `src/app/(app)/chat/[id]/chat-view.tsx`.
5. Test it with a `MockLanguageModelV4` that returns a `tool-call` (see `tests/ai.test.ts`).

## 12. AI: a new streaming endpoint

Copy `src/app/api/chat/route.ts`: guard with `getSession()` (return JSON 401), rate-limit, `assertWithinQuota`, then
`streamText({ model: ai.model(), providerOptions: ai.providerOptions(), ... })` or an agent's `.stream()`, record usage in `onEnd`,
and return `result.toUIMessageStreamResponse()` (or `createUIMessageStreamResponse`). Add the route to nothing else: `/api/*`
is not in the proxy's protected prefixes, so the handler must check auth itself.

## 13. Add a docs page

Create `content/docs/<slug>.mdx`:

```mdx
---
title: My feature
description: One sentence saying what it does and when to use it.
order: 20
---
```

It shows up in the `/docs` sidebar, at `/docs/<slug>.md`, and in `/llms.txt` automatically.
