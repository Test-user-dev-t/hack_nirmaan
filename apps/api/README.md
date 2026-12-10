# Nirmaan Backend API (`@nirman/api`)

Express + Prisma + Better Auth backend for the Nirmaan CSR tracker, plus the reminders/notification delivery worker (`src/worker.ts`). For visual architecture diagrams (topology, request pipeline, access derivation, sequences, and data map), see [docs/architecture/backend-architecture.html](../../docs/architecture/backend-architecture.html).

## Architecture & Module Layout

Every feature under `src/modules/<domain>/` follows a consistent three-layer split, with shared types and Zod input schemas imported from `@nirman/shared`:

```text
src/
├── app.ts                  # Express app wiring & middleware order
├── server.ts               # HTTP server, keep-alive timeouts & graceful shutdown
├── worker.ts               # Separate cron worker (reminders + email/push delivery)
├── http/
│   ├── request-context.ts  # Correlation IDs (x-request-id, traceparent) & request log line
│   ├── middleware.ts       # loadCaller, requireSession, roleBoundary, jsonBody, limitAuthBody
│   ├── rate-limit.ts       # In-memory rate limiter for /api/auth/* POSTs
│   └── errors.ts           # ApiError, Zod/Prisma error mapping & global errorHandler
├── lib/
│   ├── logger.ts           # Pino logger + AsyncLocalStorage request context + redaction
│   ├── permissions.ts      # Centralized RBAC, routeRefusal, donorAccess, fieldScope
│   ├── audit.ts            # Audit log writer
│   ├── pagination.ts       # Cursor/offset pagination helpers
│   └── db.ts               # Shared PrismaClient singleton
└── modules/                # auth, audit, catalog, dashboard, delivery, docs, donor,
                            # field, health, money, notifications, ops, partners, people,
                            # programs, progress, projects, reports, reviews, storage, submissions
```

- **Routes (`routes.ts`)**: thin Express routers applying `requireSession`, `requireProjectAccess`, role guards, and `jsonBody`.
- **Services (`service.ts`)**: re-enforce authorization (`assertProjectAccess`, `assertFieldScope`, `assertDonorProject`), validate payloads with `@nirman/shared` Zod schemas, and own transactions/locks.
- **Queries (`queries.ts`)**: read-only Prisma projections and pagination.

## Request Lifecycle & Security Order

Requests pass through `createApp()` (`src/app.ts`) in strict order:

1. `requestContext`: assigns/validates `x-request-id` and W3C `traceparent`, stores them in `AsyncLocalStorage`, sets response headers, and writes one structured log line on `finish` (quiet on `/health*` `< 400`, query strings stripped).
2. `helmet()`: sets security headers (`x-powered-by` disabled).
3. Health probes (`healthRouter`): public `/api/health/live`, `/api/health/ready`, `/api/health` (also mounted without `/api`).
4. Optional docs (`docsRouter`): mounted only when `ENABLE_API_DOCS="true"` at `/api/docs/` and `/api/openapi.json`.
5. Better Auth (`/api/auth/*`): `authRateLimit` → `limitAuthBody` (16 KB `Content-Length` cap, `411` if chunked without length) → `normalizeClientIp` → `toNodeHandler(auth)`. Public sign-up is disabled.
6. `/api` boundary: sets `Cache-Control: no-store` and runs `roleBoundary` (`routeRefusal()`), confining `donor` (read-only + report ack/messages + own notifications) and `field` (`/api/me`, `/api/field/*`, `/api/storage/upload-url`, `/api/notifications/*`) before routing.
7. Route handlers: `requireSession` (also rejects disabled users immediately via `disabledAt` and enriches logger context with `userId`/`role`), `requireProjectAccess`, role middleware, and `jsonBody` (`Content-Type: application/json` required, 100 KB limit).
8. `notFoundHandler` & `errorHandler`: returns standardized `ApiErrorBody` (`{ error: { code, message, fieldErrors?, requestId } }`) and logs unhandled errors with stack + `requestId`.

## Data Integrity & Concurrency

- **Append-only tables**: Postgres `BEFORE UPDATE OR DELETE` triggers enforce immutability across 15 domain tables (`submission`, `submission_kpi_value`, `submission_activity_status`, `review`, `commitment_version`, `commitment_acknowledgement`, `fund_receipt`, `expense_entry`, `report_snapshot`, `report_issue`, `audit_log`, `submission_check`, `expense_check`, `report_acknowledgement`, `report_message`). Corrections create new rows (`supersedesId` or negative receipt reversals).
- **Concurrency control**: `pg_advisory_xact_lock` guards receipt corrections, grant instalment scheduling, and daily reminder runs; `SELECT ... FOR UPDATE` locks grant rows during allocation.
- **Read-time status**: Project health (`Overdue > Stale > Behind plan > On track`) is computed at read time from approved submissions only.

## Operations: Health, Logging & Shutdown

- **Health probes**:
  - `GET /api/health/live` (or `/health/live`): process liveness only (does not query Postgres).
  - `GET /api/health/ready` (or `/health/ready`): queries `SELECT 1`; returns `503` while draining or if Postgres is unreachable.
  - `GET /api/health` (or `/health`): combined readiness check kept for compatibility.
- **Graceful shutdown (`src/server.ts`)**: on `SIGINT`/`SIGTERM`, marks readiness failing first (`setShuttingDown(true)`), drains in-flight requests up to `SHUTDOWN_GRACE_MS` (default `15000`), closes idle keep-alive sockets (`keepAliveTimeout = 65000`, `headersTimeout = 70000`), and disconnects Prisma.
- **Structured logging (`src/lib/logger.ts`)**: Pino JSON logs on `stdout` (`LOG_LEVEL`, or `LOG_PRETTY=true` for local colored output), redacting cookies, auth headers, passwords, tokens, and secrets.

## API Documentation (Swagger / OpenAPI)

- Generated specs live in `docs/openapi/openapi.json` and `docs/openapi/openapi.yaml` via `npm run docs:openapi -w @nirman/api` (`scripts/openapi.ts`, derived from `@nirman/shared` Zod schemas).
- Set `ENABLE_API_DOCS="true"` in `.env` (non-production only) to serve Swagger UI at `http://localhost:4000/api/docs/` and the spec at `http://localhost:4000/api/openapi.json`.

## Running Backend-Only Locally

```bash
# Backing services (Postgres + Azurite)
docker compose up -d db azurite

# Prisma client, migrations & optional demo seed
npm run db:generate
npm run db:migrate:deploy
npm run db:seed
npm run db:seed:demo

# Start only the API server on :4000 (tsx watch)
npm run dev:api

# Optional: reminders/delivery worker (separate process)
npm run worker        # or: npm run worker:once
```

## Checks & Build

```bash
npm run typecheck -w @nirman/shared
npm run typecheck -w @nirman/api
npm run build -w @nirman/api        # bundles dist/server.js and dist/worker.js via esbuild
npm run docs:openapi -w @nirman/api # regenerates docs/openapi/openapi.{json,yaml}
npm test -w @nirman/api             # empties DATABASE_URL; re-seed afterwards
```
