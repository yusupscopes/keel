---
name: keel
description: How to build features in this Keel codebase (Next.js 16 SaaS starter with Laravel-style batteries). Use for ANY change in this repo: adding pages, server actions, database tables, background jobs, emails, notifications, events/listeners, scheduled tasks, file uploads, caching, rate limits, realtime/live updates/WebSockets/presence, permissions/RBAC, billing, AI/LLM features (AI SDK, agents, tools, chat UI with AI Elements), env vars, admin screens, docs, or tests. Also use when asked "how do I … in Keel", to run `pnpm keel` commands, or to debug queues, mail, storage or the worker.
---

# Keel

Keel is a Next.js 16 (App Router, React 19, TypeScript) SaaS starter kit with **Laravel-style
batteries**: storage, mail, notifications, queued jobs, scheduler, cache, rate limiting, events,
audit log, realtime (WebSockets), billing, AI (Vercel AI SDK + AI Elements), teams + RBAC, admin, and a `pnpm keel` CLI. Every battery is a small facade
over a swappable driver chosen in `.env`.

Think "Laravel, but Next.js": `src/kit/` is the framework (like `vendor/`); everything else under
`src/` is app code you are expected to change.

## Before you write code

1. **This is Next.js 16, not the version you remember.** `cacheComponents` is ON, `middleware.ts`
   is now `src/proxy.ts`, `params`/`searchParams` are Promises, and caching uses `"use cache"`.
   When unsure, read the bundled docs in `node_modules/next/dist/docs/` (start with `index.md`,
   or `app/guides/authentication-with-cache-components.md` for auth-dependent pages).
2. **Use the battery, don't hand-roll it.** Need email → `mail`. Slow/failable work → a job.
   "When X happens also do Y" → event + listener. Recurring work → `src/schedule.ts`. Uploads →
   `storage`. Counters/locks/throttling → `cache` / `rateLimit`. Who-did-what → `audit.log`.
3. **Prefer the generators** — they write the file *and* register it:
   `pnpm keel make:job|make:mail|make:notification|make:event|make:listener`.
   For a new CRUD feature, start from `pnpm keel make:resource <name> [field:type…]` (types: string, text,
   integer, number, boolean, date, enum:a,b,c; `?` = optional) and then edit what it wrote, instead of
   writing the table, actions and pages by hand. Docs: `scaffolding`.
4. **Read the matching doc** in `content/docs/<topic>.mdx` (also served at `/docs/<topic>` and
   `/docs/<topic>.md`) before using a battery you haven't used yet in this session.

## Where things go

| You want to…                              | Put it in                                         | Docs                    |
| ----------------------------------------- | ------------------------------------------------- | ----------------------- |
| Add a CRUD feature (table + list/new/edit pages + actions) | `pnpm keel make:resource <name> [field:type…]`, then `pnpm db:generate && pnpm db:migrate` | `scaffolding` |
| Add a page in the logged-in app           | `src/app/(app)/<route>/page.tsx` + nav item in `src/components/app/nav.tsx` | `project-structure` |
| Add a marketing/public page               | `src/app/(marketing)/<route>/page.tsx`            | —                       |
| Mutate data from a form/button            | `"use server"` action in `src/app/(app)/<route>/actions.ts` | `auth-and-teams` |
| Add a DB table                            | new file `src/db/schema/<name>.ts`, re-export from `src/db/schema/index.ts`, then `pnpm db:generate && pnpm db:migrate` | `project-structure` |
| Run work in the background / with retries | `pnpm keel make:job <name>` → `src/jobs/`          | `queues`                |
| Send an email                             | `pnpm keel make:mail <name>` → `src/emails/` + `mail.send/queue` | `mail`    |
| Tell a user something (bell + email)      | `pnpm keel make:notification <name>` → `notify()`  | `notifications`         |
| React to something happening              | `make:event` + `make:listener` → `src/events`, `src/listeners` | `events`   |
| Run something on a schedule               | `src/schedule.ts`                                 | `scheduler`             |
| Store/serve files                         | `storage` from `@/kit/storage`                    | `storage`               |
| Cache data / throttle                     | `cache` from `@/kit/cache`, `rateLimit` from `@/kit/rate-limit` | `cache`   |
| Add a team permission                     | `src/auth/permissions.ts`, check with `can`/`authorize` | `auth-and-teams` |
| Call an LLM (text / structured output)    | `ai.text` / `ai.object` from `@/kit/ai` (in a job if slow) | `ai`       |
| Give the assistant a new ability          | a `tool()` in `src/ai/tools.ts` + `assistantTools` (+ `toolsContext` in `src/ai/assistant.ts`) | `ai` |
| Build chat / AI UI                        | AI Elements in `src/components/ai-elements/` + `useChat` from `@ai-sdk/react` | `ai` |
| Push live updates to open pages           | `realtime.publish` / event `broadcast` / notification `"broadcast"`; rules in `src/channels.ts`; hooks from `@/kit/realtime/client` | `realtime` |
| Record activity                           | `audit.log(...)` from `@/kit/audit`               | `audit-log`             |
| Add an env variable                       | `src/env.ts` (Zod) **and** `.env.example`         | `configuration`         |
| Change branding / pricing                 | `src/config/site.ts`, `src/config/plans.ts`       | `billing`               |
| Add docs or a blog post                   | `content/docs/<slug>.mdx`, `content/blog/<slug>.mdx` | —                    |

For full signatures see [references/api.md](references/api.md). For step-by-step recipes (a full
CRUD feature, a queued email, a permission-gated action, a scheduled job, a file upload, a test)
see [references/recipes.md](references/recipes.md).

## Rules (follow these every time)

**Auth & data access**
- Every Server Component, Server Action and Route Handler that touches user data calls a helper
  from `@/auth/session` first: `requireUser()`, `requireTeam()`, `requireAdmin()`, `authorize()`.
  Never trust IDs from the client; always scope queries by `team.id` (see
  `src/app/(app)/files/actions.ts` → `deleteFile`, which filters by `organizationId`).
- Team-scoped data has an `organizationId` column referencing `organization.id`.
- Pages that read the session must render inside `<Suspense>`; the `(app)` group's
  `loading.tsx` already provides this. `redirect()` inside streamed content still works.

**Jobs, events, notifications**
- Jobs must be exported from `src/jobs/index.ts` and notifications from
  `src/notifications/index.ts` (the worker finds them by name). Generators do this for you.
- Job `name`/notification `type` strings are persisted in queues and `failed_job` rows —
  don't rename them casually.
- Payloads must be JSON-serializable (ids and strings, not Drizzle rows or `Date`s).
  Give every job a `zod` `schema`.
- Throw inside `handle` to retry. Make handlers idempotent; they may run more than once.
- Listeners live only in `src/listeners/index.ts`. Use `{ queue: true, name }` for slow ones.

**Realtime**
- Anything about a user or team goes on a private or presence channel (`realtime.user(id)`,
  `realtime.team(id)`), never a public one. A new private channel needs a `defineChannel` rule in
  `src/channels.ts`, or every subscription is refused.
- Publish small payloads (ids, a title) and let the page refetch, usually with `useRefreshOn` or
  `<LiveRefresh>`. Build channel names on the server and pass them to client components as props.

**Next.js 16**
- Use `revalidatePath`/`revalidateTag` after mutations in actions.
- Use `"use cache"` + `cacheLife()` for cached UI/data, not `unstable_cache` or route
  `revalidate` exports. Use `@/kit/cache` for app data, counters and locks.
- Forms: a client component with `useActionState(action, null)` + `SubmitButton`
  (`@/components/app/submit-button`), toasting `state.error` / `state.ok`. Actions return
  `{ error: string }` or `{ ok: true }` (see `src/app/(app)/files/upload-form.tsx`).

**UI**
- Use shadcn/ui components in `src/components/ui/` (built on `@base-ui/react`, not Radix — check
  the component file for its props before using). Add new ones with `pnpm dlx shadcn@latest add <name>`.
- Page chrome: `PageHeader` from `@/components/app/page-header`; icons from `lucide-react`;
  toasts from `sonner`.

**Don't**
- Don't edit `src/kit/**` for app features; extend through drivers (`storage.use()`,
  `mail.use()`, `queue.use()`, `cache.use()`, `billing.use()`, `realtime.use()`) or app code. Fix real kit bugs there.
  `pnpm keel upgrade` three-way merges upstream Keel into the kit, so every local kit edit is a possible conflict.
- Don't hand-edit `commit` in `keel.json`; the upgrade writes it.
- Don't edit `src/db/schema/auth.ts` by hand; regenerate it with `pnpm auth:generate`.
- Don't edit existing files in `src/db/migrations/`; generate a new migration.
- Don't read `process.env` directly; import `env` from `@/env`.
- Don't commit `.env`, `.env.deploy` (production secrets) or anything in `storage/`.
- Don't run `pnpm keel deploy`, `deploy:rollback` or `deploy:restore` unless the user asked for it: they change production.

## Commands

```bash
pnpm dev                # app on :3000 (QUEUE_DRIVER=sync runs jobs inline)
pnpm dev:all            # Docker services + app + worker (use with QUEUE_DRIVER=redis)
pnpm worker             # queue worker + scheduler
pnpm keel about          # print active drivers
pnpm keel --help         # all CLI commands
pnpm db:generate && pnpm db:migrate   # after schema changes
pnpm keel queue:failed | queue:retry <id|all> | schedule:list | schedule:test <name>
pnpm keel mail:test you@example.com
pnpm keel deploy              # release committed code to the server in .env.deploy (docs: deployment)
pnpm keel deploy:status | deploy:logs [service] | deploy:rollback | deploy:backup | deploy:run <cmd>
pnpm keel upgrade --dry-run   # preview kit updates from upstream Keel; drop the flag to apply (docs: upgrading)
```

Local services (`pnpm services:up`): Postgres, Redis, Mailpit (web UI :8025), S3/RustFS (console
:9001). Ports can be remapped with `FORWARD_*` in `.env` — check `.env` before assuming a port.
Seeded admin login: `admin@example.com` / `password123`.

## Definition of done

Run all three and fix anything they report before saying a change is finished:

```bash
pnpm typecheck && pnpm lint && pnpm test
```

If you touched routes, layouts or caching, also run `pnpm build`; it catches Cache Components
errors (e.g. uncached data outside `<Suspense>`) that typecheck misses. Add or update a Vitest
test in `tests/` for new kit-level or non-trivial logic. If you changed behavior a user would
care about, update the matching `content/docs/*.mdx` page.
