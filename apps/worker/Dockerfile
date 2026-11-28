# syntax=docker/dockerfile:1
# Build context: repo root. Prunes the workspace to @lomi/worker and what it depends on.
FROM node:24-alpine AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable

FROM base AS prune
WORKDIR /repo
COPY . .
RUN pnpm dlx turbo@2.11.13 prune @lomi/worker --docker

FROM base AS build
WORKDIR /repo
COPY --from=prune /repo/out/json/ .
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile
COPY --from=prune /repo/out/full/ .
RUN pnpm turbo build --filter=@lomi/worker
# The bundle inlines workspace code and imports npm packages, so ship a flat production node_modules beside it.
RUN pnpm --filter=@lomi/worker deploy --prod --legacy --config.node-linker=hoisted /deploy

FROM node:24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build --chown=node:node /deploy/package.json ./package.json
COPY --from=build --chown=node:node /deploy/node_modules ./node_modules
COPY --from=build --chown=node:node /repo/apps/worker/dist ./dist
# Owned by node so the named volume mounted here starts out writable.
RUN mkdir -p /data/files && chown node:node /data/files
USER node
CMD ["node", "dist/index.mjs"]
