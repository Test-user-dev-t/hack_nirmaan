# AGENTS.md: rules for every AI and human working in this repo

Project: CSR project activity and progress tracking for Nirmaan (hackathon build).
Source of truth for scope: `docs/BLUEPRINT.md`. Decisions: `docs/DECISIONS.md`. Status: `PROGRESS.md`.

## Start of every session
1. Read `PROGRESS.md`, `docs/DECISIONS.md` and the GitHub issue you were given.
2. Work only on that issue's slice. Do not refactor or change files outside it.
3. Never reverse a decision in `DECISIONS.md`. If you think one is wrong, say so in your reply and stop.

## End of every session
- Update `PROGRESS.md` (what is done, what is next, blockers).
- If you made or discovered a decision, add one line to `docs/DECISIONS.md`.
- Open a PR. Do not push to `main`.

## Stack (locked)
TypeScript everywhere. Web: Next.js App Router + React, Tailwind + shadcn/ui. API: Node.js + Express.
PostgreSQL + Prisma, Better Auth, Zod, Recharts, React PDF, ExcelJS, Azure Blob (Azurite locally),
Vitest + Playwright. npm workspaces. Docker Compose for local development. Deploy target later:
Azure Container Apps (not a VM). CI/CD: GitHub Actions.
Two services (web and API) and one database. No further microservices, Redis, Kafka or Kubernetes.

## Local-first and portability
- We build and run everything locally for now. Do not add Azure, Caddy or deployment config until told to.
- All config comes from environment variables. No hostnames or connection strings in code (localhost defaults for local development only).
- Both app containers are stateless. Nothing important is written to local disk. Uploads go directly to Blob; sessions live in Postgres.
- Next.js builds with `output: "standalone"`. The API builds to `apps/api/dist/server.js`.
- The worker is a separate entry point (for example `node worker.js`), never a cron inside the web or API process.
- Migrations run as a separate command (`prisma migrate deploy`), never on app startup.
- Proxy headers (`X-Forwarded-*`) are trusted through one setting, `TRUST_PROXY`, in the API.
- `/api/health` is served by the API (also reachable through the web proxy) and returns 200.

## Web and API boundary
- `apps/web` is screens only: **no database code**, no Prisma, no Better Auth server, no business rules.
- **All business logic lives in `apps/api`.** The web app reaches it only over HTTP.
- The browser calls `/api/*` on the web origin; a Next.js rewrite forwards it to the API. CORS stays off.
- Server Components call the API at `API_URL` and forward the visitor's cookie (`src/lib/api-server.ts`).
- `API_URL` for the rewrite is fixed when the web image is built.
- Anything both apps need (Zod schemas, API types, labels) goes in `packages/shared`. No secrets or server code there.

## API route rules
- Order on every protected route: session, then role and project access, then Zod validation of input.
- Public routes: `/api/health` and `/api/auth/*` only, plus `/api/docs/*` and `/api/openapi.json` when `ENABLE_API_DOCS=true` (a sandbox switch, off by default).
- Errors are `{ "error": { "code", "message", "fieldErrors?" } }`. Better Auth and the health probe keep their own formats.
- Routes that change data accept JSON only.

## Folder layout
- `apps/web/src/app/`: routes and UI. `apps/web/src/components/`, `apps/web/src/lib/` (API client, session guard)
- `apps/api/src/modules/<name>/`: business logic and routes per module (auth, partners, projects, kpis,
  submissions, reviews, reports, import, budget, notifications, storage, health)
- `apps/api/src/lib/`: database and permissions. `apps/api/src/http/`: middleware and errors
- `apps/api/prisma/`: schema, migrations, seed
- `packages/shared/src/`: schemas and types used by both apps
- `docs/`: blueprint, decisions, ADRs

## Non-negotiable rules
- **Permissions in the API, every time.** Every query and action must check the user's role AND
  membership in the project (`project_members`). Never trust the client.
- **Append-only business records.** Commitments are versioned. KPI submissions, financial submissions
  and review decisions are never updated in place; a correction is a new row.
- **Reports use approved data only.** A finalized report stores a snapshot (resolved JSON + PDF in Blob).
- **KPI aggregation:** `cumulative` = latest approved value; `incremental` = sum. Warn if a cumulative value decreases.
- **Never average** execution, output, outcome and financial progress together.
- **Status is computed** at read time (overdue, stale after 14 days, behind plan). No stored status for that.
- **Privacy:** aggregate beneficiary numbers only. No personal beneficiary data. Photos need a consent flag before they can appear in a report.
- **Migrations:** expand/contract only. Never drop or rename a column in the same release that stops using it.
- **Secrets:** never commit them. Use `.env` (gitignored) locally, GitHub environments in CI.
- **Uploads:** browser uploads straight to Blob via short-lived SAS URL. Blobs are private.

## Definition of done for a slice
- Works against real Postgres (no mocked data in the UI)
- Zod validation on all inputs
- Unit tests for rules; Playwright test if it is on the demo path
- Permission check covered by a test (a user outside the project is rejected)
- Mobile layout checked; keyboard navigable; labels on all inputs
- `npm run lint && npm test` pass; PR description says how to try it

## Commands (run from the repository root)
- `docker compose up --build`: Postgres, Azurite, migrations, API and web (open port 3000)
- `docker compose up -d db azurite`: only Postgres and Azurite, for local `npm run dev`
- `npm run dev`: API on port 4000 and web on port 3000
- `npm run build`: build both apps
- `npm run lint`: ESLint across all workspaces
- `npm run typecheck`: `tsc --noEmit` in every workspace
- `npm test`: Vitest in every workspace. API tests **truncate** the database in `DATABASE_URL`
- `npm run db:migrate`: `prisma migrate dev`
- `npm run db:seed`: seed demo users (`admin`, `partnership`, `ops`)

## Style
- Small, readable functions; explicit types; no `any`.
- Plain language in UI text; this is for NGO staff, not engineers.
- Do not add dependencies without saying why in the PR.
