# One image for both processes:
#   web:    docker run … keel                (pnpm start)
#   worker: docker run … keel pnpm worker
FROM node:24-alpine AS base
RUN corepack enable
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# Dev dependencies are kept on purpose: the worker and migrations run through tsx and drizzle-kit.
# With docker-compose.prod.yml the production env file is mounted for this step only, so
# NEXT_PUBLIC_* values reach the build without being stored in the image.
RUN --mount=type=secret,id=env,target=/app/.env pnpm build

FROM base AS runner
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000
RUN addgroup -S app && adduser -S app -G app
COPY --from=build --chown=app:app /app ./
# Local-driver uploads; owned by the app user so a volume mounted here is writable.
RUN mkdir -p /app/storage && chown app:app /app/storage
USER app
EXPOSE 3000
CMD ["pnpm", "start"]
