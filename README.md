# Keel

[![CI](https://github.com/yusupscopes/keel/actions/workflows/ci.yml/badge.svg)](https://github.com/yusupscopes/keel/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

A batteries-included Next.js SaaS starter kit, in the spirit of Laravel: the pieces a real product
needs (storage, mail, notifications, queues, scheduler, cache, billing, teams, admin) come wired
together behind small, driver-based APIs, so you can swap infrastructure without touching app code.

## Stack

Next.js 16 (App Router) · React 19 · TypeScript · Postgres + Drizzle · Better Auth · Stripe ·
BullMQ / QStash · Vercel AI SDK + AI Elements · React Email · Tailwind 4 + shadcn/ui · Vitest

## What's included

| Feature            | API                                             | Drivers                          |
| ------------------ | ----------------------------------------------- | -------------------------------- |
| File storage       | `storage.put / get / url / temporaryUrl`        | `local`, `s3` (S3, R2, MinIO…)   |
| Mail               | `mail.send({ to, subject, react })`, `mail.queue` | `log`, `smtp`, `resend`        |
| Notifications      | `notify(user, invoicePaid, { amount })`       | `database`, `mail` channels      |
| Queues & jobs      | `defineJob(...)` → `job.dispatch(payload, { delay })` | `sync`, `redis`, `qstash`  |
| Scheduler          | `schedule.job(...).daily()` in `src/schedule.ts` | worker or `/api/cron`           |
| Cache              | `cache.remember(key, ttl, fn)`                  | `memory`, `redis`                |
| Rate limiting      | `rateLimit(key, { max, windowSeconds })`             | cache-backed                     |
| Events             | `defineEvent` / `listen`, queued listeners      | —                                |
| Billing            | `billing.checkout / portal`, webhooks           | `stripe` (behind an interface)   |
| Realtime           | `realtime.publish`, broadcast events and notifications, `useEvent` / `usePresence` | `log`, `pusher` (Pusher, Soketi, Reverb) |
| AI                 | `ai.text / ai.object`, `/chat` assistant (AI SDK + AI Elements), tools, quotas | `fake`, `anthropic`, `openai`, `gateway` |
| Auth & teams       | email/password, OAuth, verification, reset, orgs, invitations, RBAC | Better Auth |
| Admin              | users (ban, impersonate), failed jobs, audit log | —                               |
| Audit log          | `audit.log(...)`                    | —                                |
| CLI                | `pnpm keel make:job`, `queue:retry`, `schedule:run`… | —                            |
| Marketing          | landing, pricing, MDX blog + docs, sitemap, OG images | —                          |

Full docs live in `content/docs/` and are served at `/docs` when the app runs.

### Built for AI coding agents

`AGENTS.md` (with `CLAUDE.md` for Claude Code) and the `keel` skill in `.claude/skills/` teach
agents the kit's conventions, generators and definition of done. The docs are also served as
plain Markdown at `/llms.txt`, `/llms-full.txt` and `/docs/<page>.md`. See `content/docs/ai-agents.mdx`.

## Quick start

Requires Node.js 20+, pnpm and Docker.

```bash
pnpm install
cp .env.example .env
pnpm setup        # start Postgres/Redis/Mailpit/S3/Soketi, migrate, seed, create bucket
pnpm dev          # http://localhost:3000  (admin@example.com / password123)
```

Use real background workers by setting `QUEUE_DRIVER=redis` and running `pnpm dev:all`.

| Service | URL                   |
| ------- | --------------------- |
| Mailpit | http://localhost:8025 |
| S3 UI   | http://localhost:9001 (keel / keelsecret) |
| Soketi (realtime) | ws://localhost:6001 |

## Common commands

```bash
pnpm keel about                     # show kit version and active drivers
pnpm keel upgrade --dry-run         # preview kit updates for a project built from Keel
pnpm keel make:resource invoice title:string amount:integer   # a whole CRUD feature
pnpm keel make:job send-invoice     # also make:mail, make:notification, make:event, make:listener
pnpm keel queue:failed              # queue:retry <id|all>, queue:flush
pnpm keel schedule:list
pnpm db:generate && pnpm db:migrate
pnpm test && pnpm typecheck && pnpm lint
```

## Deploy

- **Your own server**: `pnpm keel deploy:init <domain> <user@host>`, then `pnpm keel deploy`. It builds
  and runs the whole stack over SSH (HTTPS, web, worker, Postgres, Redis, realtime, daily backups),
  with `deploy:rollback`, `deploy:logs` and `deploy:backup` alongside.
- **Docker by hand**: `Dockerfile` builds one image; run a second container with `pnpm worker` for
  queues and the scheduler.
- **Vercel**: use `QUEUE_DRIVER=qstash`, `STORAGE_DRIVER=s3`, `CACHE_DRIVER=redis` (Upstash);
  `vercel.json` calls `/api/cron` for the scheduler.

See `content/docs/deployment.mdx` for details.

## Contributing

Issues and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) before you start,
and report security problems privately as described in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE). Use Keel for personal and commercial projects.
