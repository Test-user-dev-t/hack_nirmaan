# PROGRESS

Last updated: 2026-12-09 (by: AI)

## Status snapshot
Phase: Progress submission built on draft schema v0.1 (schema still pending Nirman review).

## Done
- ImpactHub requirements foundation (in progress, branch `feat/impacthub-requirements`): added opportunity/feasibility/proposal-version/donor-decision/change-request/interaction/acknowledgement/escalation/team schema, yearly reporting cadence and activity-level dates/budgets; added shared validation contracts and the first opportunity/feasibility, project interaction/acknowledgement, escalation, and donor-routed change-request APIs. Operations can manage line items and link expenses; the funds view shows budget utilization alerts. Admin is removed from day-to-day write roles. Remaining requirements are tracked below; this is not the full FR-1–FR-34 implementation yet.
- Blueprint v0.3 agreed (`docs/BLUEPRINT.md`)
- Repo created
- Issue #1 (`feat/1-skeleton`): Next.js App Router + TypeScript + Tailwind + shadcn/ui + Prisma + Postgres + Better Auth email/password login (`admin`, `partnership`, `ops`), `disableSignUp: true`, `TRUST_PROXY` (`advanced.trustedProxyHeaders`), production seed guard, `isProjectMember` placeholder, `/api/health` probe, seeded demo users, protected `/dashboard` route, role badge in header, unit tests
- Issue #2 (`feat/2-docker-compose`): Multi-stage `Dockerfile`, separate `migrate` service running `prisma migrate deploy`, and stateless `app` service in `docker-compose.yml`
- Issue #3 (`feat/3-ci`): GitHub Actions CI workflow (install, Prisma generate, lint, typecheck, test, Docker image build)
- Issue #4 (`feat/4-blob-upload`): Private Azure Blob / Azurite upload round-trip with short-lived write & read SAS URLs, `/api/storage/confirm` checking stored size/MIME/magic-bytes (deleting on mismatch), Postgres `uploaded_photo` metadata, env-only storage config, local-only container/CORS bootstrap, and dashboard upload card
- Draft domain schema (`feat/6-domain-schema`): merged `domain.prisma` + User back-relations into `prisma/schema.prisma`, applied `20261205152813_domain_schema` migration with `constraints.sql` (partial KPI unique indexes, `comment_single_target`, append-only triggers), added `docs/ERD.md`, replaced `isProjectMember` placeholder with real `project_member` Postgres query, updated `prisma/seed.ts` with demo project/partner/grant/milestones/KPIs/commitments/members, and added real-Postgres Vitest constraint tests
- Projects slice (`feat/7-projects`): `/projects` list (members only, admin sees all), `/projects/[id]` with Overview / Milestones / KPIs / Team, create project, add milestone, add KPI (commitment v1), change target (new commitment version with reason, history shown), audit rows, server-side permission checks, real-Postgres tests. No schema migration.
- Split backend (`refactor/split-backend`): npm workspaces; `apps/api` (Express: Prisma, Better Auth, permissions, storage, projects, audit, health), `apps/web` (screens only, typed fetch client, `/api/*` rewrite), `packages/shared`; one image per app plus migrator; route tests with real sign-in. No feature or schema changes.
- Submissions slice (`feat/8-submissions`): Progress tab with submit form (period, KPI values per site, activity status, note, photo evidence with consent), history with computed state, detail page, corrections via `supersedesId`, API routes, shared validation including the cumulative-decrease explanation, audit rows, seed data (sites, activities, one approved update). No schema or migration change. `/api/storage/confirm` now refuses blobs already used as evidence.
- Reviews slice (`feat/9-reviews`): approve / request changes (comment required) as new review rows, review history and current decision on the submission page, changes-requested banner for ops, review queue page, comments and blockers on submissions, milestones and activities with resolve, audit rows. No schema change.
- Dashboard slice (`feat/10-dashboard`): `/dashboard` with counts, needs-attention list, project table with computed health (Overdue > Stale > Behind plan > On track), KPI progress bars per project; Recharts chart with table on the project Overview; `GET /api/dashboard/summary` and `/projects/:id/kpis`; `npm run db:seed:demo` (insert-only demo progress). Removed the storage-check card from the dashboard.
- Reports slice (`feat/11-reports`): Reports tab with period preview and generate, frozen `report_snapshot` (JSON + PDF in Blob, version per project and period), PDF (React PDF) and Excel (ExcelJS) downloads from the same tables, report page and history; approved data and consented photos only; audit rows.
- Partners and grants slice (`feat/12-partners-grants`): partner list, partner page (grants, funded projects, edit), grant page (allocations, link project, edit); allocation cap enforced with a row lock, also on project creation; audit rows; `/api/partners`, `/api/grants`.

- Funds slice (`feat/13-money`): project Funds tab with received / spent / balance, per-grant allocated / received / not yet received, append-only receipts (reversal corrections) and expenses (supersede corrections, 0 cancels), Decimal-only totals, money tables in reports (PDF, Excel, screen), audit rows.

- Reminders slice (`feat/14-reminders`): `npm run worker` / `worker:once`, Compose `worker` service, daily digests of overdue milestones and stale projects stored in `audit_log` and logged; email sending left unimplemented.

- E2E and polish (`chore/15-e2e-polish`): Playwright demo path and access tests, E2E workflow, loading pages, 403 page with role rules, 404 page, README from a clean clone, `docs/DEMO.md`; report PDFs now create the Blob container on a fresh install.

- UI redesign (`feat/ui-foundation`, with agy's PRs #26-#30): sidebar app shell with phone menu (focus trap, skip link), indigo design tokens and Inter font, shared primitives (PageHeader, Table, StatCard, EmptyState, SplitLayout, Alert, Avatar, Badge variants), split-screen sign-in, redesigned dashboard, project page with tabbed sections and side-panel forms, timeline milestones, review queue, partners and grants, donor report sheet with print layout, step-by-step progress form, list search on projects/partners/review queue. Second demo grant so no grant is over-allocated. No API or schema changes.

- Wave 2 UI (`feat/ui-foundation`): toasts and loading buttons, motion, role-based "Your work", Ctrl+K command palette, review queue split view with comparison against the last approved update, guided 5-step progress form (agy #33), axe WCAG 2.1 AA suite (agy #34) passing, Nirmaan brand (blue, logo mark), impact counters on the dashboard, verification trail on each update, printable CSR partner report (`/partners/[id]/report`), Nirmaan-style demo data with a second CSR partner.
- Signed-in navigation: moved protected pages into a shared `(authenticated)` route group so `AppShell` and the sidebar persist across page navigation; loading fallbacks now render only page content (no duplicate sidebar); retained route-specific widths and added regression tests.
- Stitch screen alignment: applied the `stitch_nirmaan_impacthub_platform` warm-neutral / forest-green tokens, light navigation rail, desktop breadcrumb and search bar, wider 1440px content frame, matching sign-in treatment, and a workspace header with horizontally scrollable project tabs. Existing routes continue to use API-backed project and progress data.
- CSR activity and progress workflow: added audited activity planning with project-member owners, due dates, sites, and expected evidence; milestone status now reflects latest approved activity updates. Added a CSV/XLSX project-plan importer with column mapping, validation preview, error-row download, duplicate handling, and an audit record; imported progress still uses submit/review. Added persisted in-app notifications for submissions, reviews, comments, blockers, assignments, and daily reminders, plus 30-second data refresh in the signed-in workspace. Applied the notification migration locally.
- Verification for the CSR workflow: `npm run typecheck`, `npm run lint`, and `npm run build` pass. The production build no longer needs network access for Google Fonts. Local development stack is running at `http://localhost:3000`.
- PWA and interaction polish: added the installable manifest, 192/512 app icons, install prompt controls, a safe offline fallback and connection notice; no private pages or API data are cached. Added per-link pending indicators, notification loading feedback, and spinner states for sign-in, sign-out, and blocker resolution. Existing entrance/menu/toast motion respects reduced-motion preferences.
- Official Nirmaan branding: replaced the temporary ImpactHub mark with the Nirmaan.org wordmark and favicon; primary controls, charts, login, report, PWA chrome, and neutral surfaces now use the public site's blue/cyan/yellow and white/gray palette.

| Slice | Owner (human / AI) | Branch | Notes |
| --- | --- | --- | --- |
| Slices 1–8 of `docs/BUILD_PLAN.md` | AI (Claude) | `feat/8-submissions` and stacked branches | One PR per slice, each based on the previous one; merge in order |

## Temporary overrides (pick up before freeze / issue #5)
- **PR CI paused:** `.github/workflows/ci.yml` temporarily runs only on `push` to `main` and manual `workflow_dispatch` (`pull_request` commented out) to conserve private-repo GitHub Actions minutes. Any agent finishing pre-freeze / starting issue #5 must uncomment `pull_request:` in `.github/workflows/ci.yml` (and verify local `npm run lint && npm run typecheck && npm test` before every PR while paused).

## Next
1. Re-enable `pull_request:` in `.github/workflows/ci.yml` before code freeze / issue #5
2. Deploy to Azure Container Apps (issue #5): two apps, API internal only, `TRUST_PROXY=true` behind the ingress
3. Review draft schema against Nirman's real spreadsheet and donor report
4. Remaining slices in `docs/BUILD_PLAN.md`
5. Accessibility audit with axe (agy, Task H)
6. Gaps in project setup: add partner/grant, activities, edit project status and members, mark a milestone complete, Playwright tests
7. Continue matching the Stitch references on secondary screens and use a real Nirmaan spreadsheet to validate the import mapping against live data
8. Complete ImpactHub requirements: proposal PDF/DOCX and donor approval/conversion flow; opportunity/pipeline UI; change-request and communication UI; scheduled report workflow/cadence/reminders; teams and admin user management; oversight flags; activity timeline/calendar and budget integration tests; Nirmaan confirmations and tracker import mapping

## Blockers / waiting on
- Same-page navigation regression on `feat/ui-foundation`: project tab links (and sometimes a refresh after saving) are dropped by the client router; `main` is fine (15/15), first bad commit 834ef60. Parked by the user; agy's PR #32 (refresh retry) is open and unmerged
- Lists have search but no pagination, and the dashboard, partners and review-queue pages make one API call per row; both need API work before real data volumes
- Upload links allow overwriting a blob for 5 minutes, including after it was verified; tighten before relying on evidence
- Abandoned uploads are never cleaned up from Blob storage
- API Docker image is large (about 1.2 GB): the production install pulls in optional peer packages such as `next`; trim before deploying
- Without a trusted ingress (local Compose), all browsers share one sign-in rate-limit bucket, because the API only sees the web container
- `docs/BLUEPRINT.md` is referenced by AGENTS.md but is not in the repo
- `npm test` truncates whatever database `DATABASE_URL` points to: re-run `npm run db:seed` afterwards, or point tests at a separate database
- Confirm with organizers: Azure provided?
- Ask Nirman for one real spreadsheet and one real donor report

## Open questions
See "Open questions for Nirman" in `docs/BLUEPRINT.md`.
