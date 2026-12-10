# Build from the repository root: docker build -f apps/api/Dockerfile .
FROM node:22-alpine AS base
RUN apk add --no-cache openssl libc6-compat
WORKDIR /app

FROM base AS manifests
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/

FROM manifests AS deps
RUN npm ci --no-audit --no-fund -w @nirman/api -w @nirman/shared --include-workspace-root
COPY apps/api/prisma apps/api/prisma
RUN npm run db:generate -w @nirman/api

FROM deps AS migrator
WORKDIR /app/apps/api
CMD ["npx", "prisma", "migrate", "deploy"]

# One-off tasks (migrate, seed) for a deployed environment. Started as a job, never as a service.
FROM deps AS tools
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/api apps/api
WORKDIR /app/apps/api
CMD ["sh", "scripts/task.sh"]

FROM deps AS builder
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN npm run build -w @nirman/api
# The route list is generated from the code in this image, so the docs always match what is deployed.
RUN npm run docs:openapi -w @nirman/api

FROM base AS prod-deps
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY packages/shared/package.json packages/shared/
# Better Auth can see Next.js as an optional peer when the web workspace is present.
# Prune the copied lock to the API graph before installing, keeping its pinned versions.
RUN npm pkg set 'workspaces[0]=apps/api' 'workspaces[1]=packages/shared' \
    && npm pkg delete devDependencies \
    && npm prune --package-lock-only --omit=dev --omit=optional --omit=peer --ignore-scripts --no-audit --no-fund \
    && npm ci --omit=dev --omit=optional --omit=peer --ignore-scripts --no-audit --no-fund \
    && npm prune --omit=dev --omit=optional --omit=peer --ignore-scripts --no-audit --no-fund \
    && test ! -d node_modules/next

FROM base AS runner
ENV NODE_ENV=production
ENV PORT=4000
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 api
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/apps/api/package.json apps/api/package.json
COPY --from=builder /app/apps/api/dist apps/api/dist
COPY --from=builder /app/docs/openapi/openapi.json apps/api/dist/openapi.json
WORKDIR /app/apps/api
USER api
EXPOSE 4000
CMD ["node", "dist/server.js"]
