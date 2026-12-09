# Keel API cheat sheet

Exact signatures of the kit facades. Source of truth is `src/kit/**`; if this file and the source
disagree, trust the source and fix this file.

## Session & permissions — `@/auth/session` (server only)

```ts
getSession(): Promise<Session | null>                 // cached per request
requireUser(): Promise<User>                           // redirect("/sign-in") if signed out
requireTeam(): Promise<{ user, session, team, role }>  // redirect("/onboarding") if no team
requireAdmin(): Promise<User>                          // site admin (user.role === "admin"), else redirect("/dashboard")
can(perms: { [resource]: action[] }): Promise<boolean> // checks the active team
authorize(perms): Promise<void>                        // throws ForbiddenError
class ForbiddenError extends Error
```

`team` is a Better Auth `organization` row. `role` is `"owner" | "admin" | "member"`.
Resources and actions are declared in `src/auth/permissions.ts` (`statement`) and granted per role in the same file.
Client-side: `authClient` from `@/auth/client` (Better Auth React client with organization and admin plugins).

## Database — `@/db`, `@/db/schema`

```ts
import { db } from "@/db";                         // Drizzle (postgres-js)
import { file, notification, user, organization, member } from "@/db/schema";
import { and, desc, eq } from "drizzle-orm";
```

Conventions used in `src/db/schema/app.ts`: text ids via `crypto.randomUUID()`,
`timestamp({ withTimezone: true })`, `organizationId` FK with `onDelete: "cascade"` for team data,
and an index on `organizationId`. Drizzle uses `casing: "snake_case"`: write camelCase keys in TS (`organizationId`) and they become
snake_case columns (`organization_id`). Don't pass explicit column names.

## Queue — `@/kit/queue`

```ts
defineJob<P>({
  name: string,               // unique, stable, kebab-case
  schema?: z.ZodType<P>,      // validated on dispatch and before handle
  retries?: number,           // default 3
  backoff?: number,           // seconds, default 10 (exponential on redis/qstash)
  queue?: string,             // default "default" (redis driver)
  handle(payload: P, ctx: { attempt, maxAttempts, jobId? }): Promise<void> | void,
  failed?(payload: P, error: Error): Promise<void> | void,
})
job.dispatch(payload, { delay?: number | "30s" | "10m" | "2h" | "1d" })
job.dispatchSync(payload)     // run now, in-process
queue.use(driver)             // tests: { push: async (job, payload, opts) => ({}) }
```

Drivers (`QUEUE_DRIVER`): `sync` (inline), `redis` (BullMQ + `pnpm worker`), `qstash` (POST `/api/queue`).
Failed jobs go to the `failed_job` table: `pnpm keel queue:failed`, `queue:retry <id|all>`, `queue:flush`, or `/admin/jobs`.

## Mail — `@/kit/mail`

```ts
mail.send({ to, subject, react?, html?, text?, cc?, bcc?, replyTo?, attachments?, from? })
mail.queue({ ...same })      // renders now, sends from the queue
mail.use(driver)             // tests: { send: async (msg) => ({}) }
```

Templates are in `src/emails/*.tsx` and use `EmailLayout`, `EmailButton` and `paragraph` from `./layout`.
Drivers (`MAIL_DRIVER`): `log`, `smtp`, `resend`.

## Notifications — `@/kit/notifications`

```ts
defineNotification<D>({
  type: string,                                     // stable id, stored on rows
  via: ("database" | "mail")[] | ((user, data) => Channel[]),
  queue?: boolean,                                  // deliver via the queue
  toDatabase?: (user, data) => { title, body?, actionUrl?, data? },
  toMail?: (user, data) => { subject, react },      // defaults to a generic template from toDatabase
})
notify(users: Notifiable | Notifiable[], notification, data)   // pass `undefined` when D = void
// Notifiable = { id: string; email: string; name: string }
```

## Events — `@/kit/events`

```ts
const orderShipped = defineEvent<{ orderId: string }>("order.shipped");   // in src/events/index.ts
listen(orderShipped, async function name(payload) {...});                  // in src/listeners/index.ts
listen(orderShipped, handler, { queue: true, name: "unique-name" });       // run in the worker
await orderShipped.emit({ orderId });
```

Built-in events: `userRegistered`, `subscriptionUpdated`, `fileUploaded` (all in `@/events`).
An inline listener that throws is logged and does not break the caller.

## Scheduler — `@/kit/scheduler` (register in `src/schedule.ts`)

```ts
schedule.job(someJob, payload?)        // dispatches the job when due
schedule.call("name", async () => {})  // runs a function when due
  .everyMinute() | .everyFiveMinutes() | .everyFifteenMinutes() | .hourly()
  .daily() | .dailyAt("08:00") | .weekly() | .monthly() | .cron("*/10 9-17 * * 1-5")
  .timezone("Asia/Jakarta")
  .withoutOverlapping()
```

It runs inside `pnpm worker`, from `GET /api/cron` (with `Authorization: Bearer $CRON_SECRET`), or from `pnpm keel schedule:run`.

## Storage — `@/kit/storage`

```ts
storage.put(path, body: string | Buffer | Blob | File, { visibility?: "private" | "public", contentType? }) // → key
storage.putFile(dir, file: File, opts?)   // random filename → key
storage.get(key): Promise<Buffer | null>
storage.exists(key): Promise<boolean>
storage.delete(key)
storage.url(key)                          // public/ keys only; throws on private keys
storage.temporaryUrl(key, seconds = 300)  // signed URL
storage.use(driver)
```

Keys are prefixed with `public/` or `private/`. Save the returned key in the DB (see the `file` table).
Drivers (`STORAGE_DRIVER`): `local` (served by `/api/files/...`), `s3` (S3, R2, MinIO, RustFS).

## Cache & rate limit — `@/kit/cache`, `@/kit/rate-limit`

```ts
cache.get<T>(key)
cache.set(key, value, ttlSeconds?)
cache.remember<T>(key, ttlSeconds, () => T | Promise<T>)
cache.increment(key, by = 1, ttlSeconds?)
cache.forget(key)
cache.flush()
cache.use(new MemoryStore())

rateLimit(key, { max, windowSeconds }) // → { success, remaining, resetAt }
```

## Audit — `@/kit/audit`

```ts
audit.log(action: "resource.verb", {
  actorId?, organizationId?, subject?: { type, id }, metadata?, ipAddress?,
}) // never throws
```

## Billing — `@/kit/billing`

```ts
billing.plan(orgId)          // current plan from src/config/plans.ts
billing.subscribed(orgId)    // boolean
billing.subscription(orgId)  // row or null
billing.checkout({ organizationId, email, planId, interval }) // → { url }
billing.portal(orgId)        // → { url }
billing.use(provider)        // swap the payment provider
```

Plans and feature flags are in `src/config/plans.ts`. Stripe webhooks arrive at `/api/webhooks/stripe` and emit `subscriptionUpdated`.

## Realtime — `@/kit/realtime` (server), `@/kit/realtime/client` (browser)

```ts
// server
await realtime.publish(channel | channel[], event, data?, { except?: socketId })  // never throws
realtime.user(userId) / realtime.team(teamId) / realtime.teamPresence(teamId)       // channel names
privateChannel("x.1") → "private-x.1"   presenceChannel("x.1") → "presence-x.1"   (public = plain name)
defineChannel("project.{id}", (user, { id }) => boolean | presenceInfo)             // in src/channels.ts
realtime.fake() → Published[]   realtime.use(driver | null)                          // tests / custom driver

// broadcast an event (queued unless now: true)
defineEvent<P>(name, { broadcast: { on: (p) => channel | channel[] | [], as?, with?: (p) => data, now? } })
// broadcast a notification: via: [..., "broadcast"], optional toBroadcast(user, data); event "notification"

// browser ("use client")
useEvent<T>(channel, "event" | ["a", "b"], (data, event) => …)
useRefreshOn(channel, "event" | [...], debounceMs?)       // router.refresh() on events
const { members, me, count } = usePresence<Info>(presenceChannel)
getSocketId()                                             // send as `except` to skip the sender
<LiveRefresh channel={...} events="..." />                // @/components/realtime/live-refresh
```

- Driver: `REALTIME_DRIVER` = `log` (off) | `pusher` (Pusher, Soketi, Reverb). Browser config: `NEXT_PUBLIC_PUSHER_*`.
- Auth endpoint: `POST /api/broadcasting/auth` (pusher-js calls it); it checks the session, then `src/channels.ts`.
- `pnpm keel realtime:ping [channel]` checks the connection.

## AI — `@/kit/ai`, `@/kit/ai/chats`

```ts
ai.model(alias?)             // LanguageModel for "default" | "fast" on AI_PROVIDER
ai.providerOptions(alias?)   // pass with every AI SDK call (Anthropic effort + refusal fallbacks)
ai.modelId(alias?)           // resolved model id string
await ai.text({ prompt, system?, alias?, usage?: { organizationId, userId?, feature } })    // → { text, usage, ... }
await ai.object({ schema, prompt, system?, alias?, usage? })                              // → { output, ... }
await ai.usage.record(ctx, result.usage, modelId?)   // never throws
await ai.usage.monthToDate(orgId)                    // tokens this month (UTC)
await ai.usage.assertWithinQuota(orgId)              // throws AiQuotaExceededError (plan.limits.aiTokensPerMonth)
ai.use(alias => model)       // tests: swap in MockLanguageModelV4 from "ai/test"; ai.use(null) restores

chats.create(owner) / find(id, owner) / list(owner) / saveMessages(id, owner, msgs) / rename / delete
// owner = { organizationId, userId } from requireTeam(); every query is scoped to it
```

- Config: `src/config/ai.ts` (models per provider, effort, assistant instructions, maxSteps, rate limit, suggestions).
- Agent: `assistant` in `src/ai/assistant.ts` (`ToolLoopAgent`), typed messages `AssistantUIMessage`.
- Tools: `src/ai/tools.ts`. Team-scoped tools declare `contextSchema: teamContext` and read `context.organizationId`; the agent fills it in `prepareCall`.
- Endpoint: `POST /api/chat` body `{ id, message }`. UI: `src/app/(app)/chat/[id]/chat-view.tsx`.
- AI SDK v7 docs are bundled at `node_modules/ai/docs/`; read them instead of relying on memory (v7 renamed many APIs).

## Env — `@/env`

```ts
import { env } from "@/env";   // Zod-validated, typed
```

To add a variable, add it to the schema in `src/env.ts`, add it with a comment to `.env.example`,
and use `env.MY_VAR`. Never read `process.env` directly in app code.

## Logger — `@/kit/logger`

```ts
logger.info("[scope] message", { meta }); // debug (hidden in production) | info | warn | error
```
