# syntax=docker/dockerfile:1
# To use this Dockerfile, you have to set `output: 'standalone'` in your next.config.mjs file.
# From https://github.com/vercel/next.js/blob/canary/examples/with-docker/Dockerfile

FROM node:26.13.1-alpine AS base

# The pnpm this repo is locked with. Corepack would fetch the latest pnpm,
# which the corepack bundled with this Node cannot run.
RUN npm install -g pnpm@10.11.0

# Install dependencies only when needed
FROM base AS deps
# Check https://github.com/nodejs/docker-node/tree/b4117f9333da4138b03a546ec926ef50a31506c3#nodealpine to understand why libc6-compat might be needed.
RUN apk add --no-cache libc6-compat
WORKDIR /app

# Install dependencies based on the preferred package manager
COPY package.json yarn.lock* package-lock.json* pnpm-lock.yaml* pnpm-workspace.yaml* ./
COPY patches ./patches
COPY scripts/install-commit-hooks.mjs ./scripts/install-commit-hooks.mjs
RUN --mount=type=cache,id=cilas-pnpm,target=/pnpm/store,sharing=locked \
  if [ -f yarn.lock ]; then yarn --frozen-lockfile; \
  elif [ -f package-lock.json ]; then npm ci; \
  elif [ -f pnpm-lock.yaml ]; then pnpm i --frozen-lockfile --store-dir=/pnpm/store; \
  else echo "Lockfile not found." && exit 1; \
  fi


# Rebuild the source code only when needed
FROM base AS builder
WORKDIR /app

# next.config validates the environment (src/env.ts) and the build reads
# Payload, so the build needs some runtime variables. Build arguments show in
# `ps` and in the image metadata, so they hold only non-secret and public
# values (the NEXT_PUBLIC_* ones are inlined in the browser bundle anyway).
# Dokploy passes DATABASE_URL as a build secret (buildSecrets), mounted in the
# two RUN steps below and never stored in the image. PAYLOAD_SECRET, the R2 keys
# and TYPESENSE_API_KEY are runtime-only: the build gets placeholders, and the
# runner stage gets the real values at run time.
ARG R2_BUCKET
ARG R2_ENDPOINT
ARG R2_PUBLIC_URL
ARG R2_REGION=auto
ARG NEXT_PUBLIC_SERVER_URL
# Typesense build values: the browser-side InstantSearch inlines the
# NEXT_PUBLIC_* values at build time, so they must exist in this stage.
ARG TYPESENSE_HOST
ARG TYPESENSE_PORT
ARG TYPESENSE_PROTOCOL
ARG NEXT_PUBLIC_TYPESENSE_API_KEY
ARG NEXT_PUBLIC_TYPESENSE_HOST
ARG NEXT_PUBLIC_TYPESENSE_PORT
ARG NEXT_PUBLIC_TYPESENSE_PROTOCOL
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY
# PostHog: the browser bundle inlines the key, and next.config.ts reads both
# when it builds the /ingest forwarding.
ARG NEXT_PUBLIC_POSTHOG_KEY
ARG NEXT_PUBLIC_POSTHOG_HOST
ARG RUN_DATABASE_MIGRATIONS=true
# Placeholders for what src/env.ts requires; nothing the build writes depends on
# them. The Typesense plugin stays off without TYPESENSE_API_KEY.
ENV PAYLOAD_SECRET=build-placeholder-not-a-secret R2_ACCESS_KEY_ID=build-placeholder R2_SECRET_ACCESS_KEY=build-placeholder R2_PRIVATE_BUCKET=cilas-private R2_PRIVATE_ACCESS_KEY_ID=build-placeholder R2_PRIVATE_SECRET_ACCESS_KEY=build-placeholder
ENV R2_BUCKET=$R2_BUCKET R2_ENDPOINT=$R2_ENDPOINT R2_PUBLIC_URL=$R2_PUBLIC_URL R2_REGION=$R2_REGION NEXT_PUBLIC_SERVER_URL=$NEXT_PUBLIC_SERVER_URL TYPESENSE_HOST=$TYPESENSE_HOST TYPESENSE_PORT=$TYPESENSE_PORT TYPESENSE_PROTOCOL=$TYPESENSE_PROTOCOL NEXT_PUBLIC_TYPESENSE_API_KEY=$NEXT_PUBLIC_TYPESENSE_API_KEY NEXT_PUBLIC_TYPESENSE_HOST=$NEXT_PUBLIC_TYPESENSE_HOST NEXT_PUBLIC_TYPESENSE_PORT=$NEXT_PUBLIC_TYPESENSE_PORT NEXT_PUBLIC_TYPESENSE_PROTOCOL=$NEXT_PUBLIC_TYPESENSE_PROTOCOL NEXT_PUBLIC_TURNSTILE_SITE_KEY=$NEXT_PUBLIC_TURNSTILE_SITE_KEY NEXT_PUBLIC_POSTHOG_KEY=$NEXT_PUBLIC_POSTHOG_KEY NEXT_PUBLIC_POSTHOG_HOST=$NEXT_PUBLIC_POSTHOG_HOST
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Next.js collects completely anonymous telemetry data about general usage.
# Learn more here: https://nextjs.org/telemetry
# Uncomment the following line in case you want to disable telemetry during the build.
# ENV NEXT_TELEMETRY_DISABLED 1

# Bring the database up to the schema this code expects, once, before the
# build: `next build` reads Payload to prerender pages, so it needs the new
# tables. A failed migration fails the deploy and the running site stays as
# it was. Payload's `prodMigrations` would instead run in every build worker.
# db:migrate selects static production exports: Lexical's default Node exports
# use top-level dynamic imports that can deadlock under Payload's tsx loader.
RUN --mount=type=secret,id=DATABASE_URL,env=DATABASE_URL,required=true \
  case "$RUN_DATABASE_MIGRATIONS" in \
    true) pnpm db:migrate ;; \
    false) echo "Database migrations disabled for this build" ;; \
    *) echo "RUN_DATABASE_MIGRATIONS must be true or false" >&2; exit 1 ;; \
  esac

# CI typechecks and builds each commit before it asks Dokploy to deploy it.
ARG SKIP_BUILD_TYPECHECK=true
ENV SKIP_BUILD_TYPECHECK=$SKIP_BUILD_TYPECHECK

# Keep compiler work between source changes on the same Dokploy builder.
# Scheduled maintenance cannot rely on the web server's dependency trace, so
# it is packaged separately; it reads only source and node_modules, so it runs
# alongside the build and either failure fails this step.
RUN --mount=type=secret,id=DATABASE_URL,env=DATABASE_URL,required=true \
  --mount=type=cache,id=cilas-next,target=/app/.next/cache,sharing=locked \
  node scripts/build-search-maintenance.mjs & maintenance=$!; \
  pnpm run build; build=$?; \
  wait "$maintenance"; maintenance=$?; \
  [ "$build" -eq 0 ] && [ "$maintenance" -eq 0 ]

# Production image, copy all the files and run next
FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production
# Uncomment the following line in case you want to disable telemetry during runtime.
# ENV NEXT_TELEMETRY_DISABLED 1

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

# Remove this line if you do not have this folder
COPY --from=builder /app/public ./public

# Set the correct permission for prerender cache. Production mounts a volume
# on .next/cache/images so optimized images survive a deploy; an empty volume
# takes this folder's owner, so the server can write to it.
RUN mkdir -p .next/cache/images
RUN chown -R nextjs:nodejs .next

# Automatically leverage output traces to reduce image size
# https://nextjs.org/docs/advanced-features/output-file-tracing
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/.maintenance ./maintenance

USER nextjs

EXPOSE 3000

ENV PORT=3000

# server.js is created by next build from the standalone output
# https://nextjs.org/docs/pages/api-reference/next-config-js/output
#
# The server has no IPv6 route, and a TCP connect to Cloudflare (the R2 bucket
# that next/image fetches from) takes about 300ms from it. Node tries each
# address for only 250ms by default, so most fetches failed with ETIMEDOUT.
# Give each address 2s.
CMD HOSTNAME="0.0.0.0" node --network-family-autoselection-attempt-timeout=2000 server.js
