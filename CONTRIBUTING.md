# Contributing to Keel

Thanks for helping. Bug reports, docs fixes, new drivers and small features are all welcome.

## Before you start

- **Bugs:** open an issue with steps to reproduce, unless it's a one-line fix.
- **Features:** open an issue first so we can agree on the API before you write the code.
  Keel aims to stay small, so not every good idea will fit in the core.
- **Security problems:** don't open a public issue. See [SECURITY.md](SECURITY.md).

## Set up

```bash
pnpm install
cp .env.example .env
pnpm setup        # starts Docker services, migrates, seeds, creates the storage bucket
pnpm dev
```

## Make a change

1. Branch from `main`.
2. Follow the conventions in [AGENTS.md](AGENTS.md) and `.claude/skills/keel/SKILL.md`.
   They apply to people as well as AI agents.
3. Framework code goes in `src/kit/`. Keep app-specific code out of it.
4. If you change behavior a user can see, update the page in `content/docs/`. If you change a
   kit API, also update `.claude/skills/keel/references/api.md`.
5. Add or update tests in `tests/`.
6. Before you open a pull request, run:

   ```bash
   pnpm typecheck && pnpm lint && pnpm test && pnpm build
   ```

## Commits and pull requests

- Write commit messages in the [Conventional Commits](https://www.conventionalcommits.org) style,
  for example `feat(queue): add delayed retries` or `fix(storage): handle empty keys`.
- Keep each pull request to one change. Small pull requests are reviewed faster.
- Say what changed and why, and how you tested it.

## Code of conduct

By taking part, you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md).
