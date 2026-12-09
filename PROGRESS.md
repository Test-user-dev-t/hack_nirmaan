# PROGRESS

Last updated: 2026-12-09 (by: AI)

## Status snapshot
Phase: Progress submission built on draft schema v0.1 (schema still pending Nirman review).

## Done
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

- Partnership manager (`feat/20-partnership-manager`, schema + API only, no UI, no test files): `grant_instalment` and `report_due` tables and `fund_receipt.instalmentId` (expand-only migration `20261209100000`); `GET/POST /api/grants/:id/instalments` and `.../:instalmentId/cancel`; `GET/POST /api/projects/:id/reports/dues` and `.../dues/:dueId/cancel`; `GET /api/partners/portfolio` (per funder: committed, received, outstanding, overdue, next instalment, next report). Receipts accept an optional `instalmentId`. Smoke-checked against real Postgres with curl. Next: web screens, then a calendar of due dates.

- Dynamic programs (`feat/21-dynamic-programs`, schema + API only): program templates with KPIs, milestones and a site label (`/api/programs`), start a project from one (`programTemplateId` + `kpiTargets` on `POST /api/projects`; `siteLabel` and `programName` on the project), configurable expense categories and report kinds (`/api/catalog`), expense and field forms read categories from the database, report dues use report kinds. Migration `20261209120000` (expand-only; backfills `report_due.kindId`). `npm run db:seed:templates` adds three starter templates. Next: web screens for templates and lists.

- Funds slice (`feat/13-money`): project Funds tab with received / spent / balance, per-grant allocated / received / not yet received, append-only receipts (reversal corrections) and expenses (supersede corrections, 0 cancels), Decimal-only totals, money tables in reports (PDF, Excel, screen), audit rows.

- Reminders slice (`feat/14-reminders`): `npm run worker` / `worker:once`, Compose `worker` service, daily digests of overdue milestones and stale projects stored in `audit_log` and logged; email sending left unimplemented.

- E2E and polish (`chore/15-e2e-polish`): Playwright demo path and access tests, E2E workflow, loading pages, 403 page with role rules, 404 page, README from a clean clone, `docs/DEMO.md`; report PDFs now create the Blob container on a fresh install.

- UI redesign (`feat/ui-foundation`, with agy's PRs #26-#30): sidebar app shell with phone menu (focus trap, skip link), indigo design tokens and Inter font, shared primitives (PageHeader, Table, StatCard, EmptyState, SplitLayout, Alert, Avatar, Badge variants), split-screen sign-in, redesigned dashboard, project page with tabbed sections and side-panel forms, timeline milestones, review queue, partners and grants, donor report sheet with print layout, step-by-step progress form, list search on projects/partners/review queue. Second demo grant so no grant is over-allocated. No API or schema changes.

- Wave 2 UI (`feat/ui-foundation`): toasts and loading buttons, motion, role-based "Your work", Ctrl+K command palette, review queue split view with comparison against the last approved update, guided 5-step progress form (agy #33), axe WCAG 2.1 AA suite (agy #34) passing, Nirmaan brand (blue, logo mark), impact counters on the dashboard, verification trail on each update, printable CSR partner report (`/partners/[id]/report`), Nirmaan-style demo data with a second CSR partner.
- Signed-in navigation: moved protected pages into a shared `(authenticated)` route group so `AppShell` and the sidebar persist across page navigation; loading fallbacks now render only page content (no duplicate sidebar); retained route-specific widths and added regression tests.
- Field coordinator and funder roles, API and schema only (`feat/18-roles`): expand-only migration `20261209070115_field_and_donor_roles` (`FIELD` project role, `siteId` on member/submission/expense, `submissionId` on expense, `partner_contact`, append-only `report_issue`, partial unique indexes, FIELD-needs-site check); `field` and `donor` user roles; global route boundary (donors read-only, outside roles only reach their own surface); `/api/field/*` (today, site-scoped updates, own history, corrections), `/api/donor/*` (overview, project, issued reports, redacted downloads), `POST /api/reports/:snapshotId/issue`, admin `/api/people`; demo seed with two coordinators, two funder contacts and one issued + one unissued report. Checked by hand against the live API.
- CSR audit & governance controls, schema and API only (`feat/19-csr-governance`): expand-only migration `20261209073000_csr_audit_and_governance` (`user.disabledAt`/`disabledReason`/`disabledById`, `audit_log.ipAddress`/`userAgent` + actor index, immutable `audit_log_append_only` trigger, DB-level `review_maker_checker` trigger forbidding self-reviews); session + sign-in blocking for disabled accounts (`databaseHooks.session.create.before`, `resolveSession`); runtime maker-checker guard in `createReview` and `listReviewQueue`; expanded admin `/api/people` (create staff, role changes with last-admin/self guards, soft disable/enable with immediate session revocation, donor contact revoke); project team governance (`GET/POST/DELETE /api/projects/:id/members`); admin read-only audit feed (`GET /api/audit`); updated `seed.ts` (reset disabled state on core demo logins) and `seed-roles.ts` (added `compliance@nirman.org`, disabled `former.ops@nirman.org`, and initial governance audit entries). Applied migrations, ran `db:seed` + `db:seed:demo` idempotently, and verified live Postgres endpoints/triggers. Tests and web UI updates deferred per user request.
- UI refresh: refined shared page headers, cards, tables, forms, stats and empty states across the screens; added persistent collapsible navigation, dark appearance, larger-text controls and a data-backed dashboard journey. Zero approved outcome values are not presented as impact. Code review only; tests, lint and screenshots were skipped at the user's request.

| Slice | Owner (human / AI) | Branch | Notes |
| --- | --- | --- | --- |
| Slices 1–8 of `docs/BUILD_PLAN.md` | AI (Claude) | `feat/8-submissions` and stacked branches | One PR per slice, each based on the previous one; merge in order |

## Temporary overrides (pick up before freeze / issue #5)
- CI now runs on pull requests. It installs dependencies, prepares Prisma and the CI database, runs lint, typecheck and tests, builds the apps and API/migrator/web images, and lists image tags in the Actions summary.

## Next
1. Deploy to Azure Container Apps (issue #5): two apps, API internal only, `TRUST_PROXY=true` behind the ingress
2. Review draft schema against Nirman's real spreadsheet and donor report
3. Remaining slices in `docs/BUILD_PLAN.md`
4. Accessibility audit with axe (agy, Task H)
5. Gaps in project setup: add partner/grant, activities, edit project status and members, mark a milestone complete, Playwright tests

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

## Next (governance)
- Web UI screens for admin staff/user governance, project team member assignments, and `/audit` viewer.
- Integration tests for maker-checker self-review prevention, disabled-user session blocking, `audit_log` immutability trigger, `/api/people`, `/api/projects/:id/members`, and `/api/audit` (skipped in this slice per user request).
- Apply `20261209073000_csr_audit_and_governance` migration against local/target Postgres with `prisma migrate deploy` when DB is running.

## Next (roles)
- Web screens: `/field` (Today, report form) and `/portal` (overview, project, reports), "Issue to funder" on the report page, admin people form. Not started (user asked for API and schema only).
- Tests for the roles slice (a draft exists outside the repo; not added at the user's request).
- Blocker: none. Decide whether to drop `project_member_projectId_userId_key` later (contract step) so a coordinator can cover two sites.


## Done (roles, programmes, finance: API and schema only)
- New roles `program_lead`, `finance`; programme leads, `GET /api/programs/:id/rollup`, `PUT /api/programs/:id/leads`.
- Ops: sites, activities, first check (`/api/submissions/:id/checks`, `/api/checks/queue`), `/api/ops/overview`, field-coordinator assignment.
- Finance: `/api/projects/:id/money/expenses/:expenseId/checks`, `/api/finance/expense-queue`.
- Funding source fields on grants and funder kind; portfolio split by origin.
- Migration `20261209140000_roles_programs_finance`; demo users program@ and finance@nirman.org.
- OpenAPI: `docs/openapi/openapi.{json,yaml}`, `npm run docs:openapi`.
- No UI. The web app only got two role-name entries so it still typechecks.
- Known: `apps/api/src/modules/projects/__tests__/routes.test.ts` has 11 failing tests that also fail on `main` before this change (sign-in cookie not accepted in tests); not caused by this slice. No new tests added (not asked).
## Next
- UI for sites/activities, first check, finance queue, programme rollup; utilisation-certificate export; verify real funder report formats.

## Done (five roles only)
- Removed `program_lead` and `finance`; their duties folded into admin, partnership and ops (see DECISIONS). OpenAPI regenerated. Unused `program_lead` table remains until a contract migration.

## Done (donor acknowledge and questions: API and schema only)
- `POST /api/donor/reports/:id/acknowledge`, `GET /api/donor/reports/:id/thread`, `POST /api/donor/reports/:id/messages`; staff `GET /api/reports/:id/threads`, `POST /api/reports/:id/replies` (admin, partnership). Migration `20261209160000_donor_feedback`. Donor report list now carries `acknowledgedAt` and `messageCount`.
## Next
- Funder email notifications (report issued, instalment overdue) on the existing reminders worker; UI for the portal thread.

## Done (field: idempotent sends and blockers, API and schema only)
- `clientId` and `capturedAt` on `POST /api/field/submissions` and `/correct` (replay returns 200 with `duplicate: true`); `POST/GET /api/field/blockers`; `siteName` on staff comments. Migration `20261209170000_field_idempotent_blockers`.
## Next
- Event entries (camps, drives, volunteer hours), gender and disability breakdown, funnel stages, photo time and location, several sites per coordinator; UI for offline drafts.

## Done (hardening: API, schema and tests)
- Target change guard, first-check escalation and reminders, ops overview `checksOverdue`, grant `allowedCategories` enforced on spending, role CHECK constraint, `program_lead` table dropped, roll-up scoped to membership, daily caps, new tests in `modules/hardening`.
- Not done: several sites per field coordinator (needs the one-site unique index dropped and every field read to take a site), on-behalf-of visibility for intermediary funders' members (needs a decision on modelling them), a read-only leadership role (you asked for five roles).

## Done (scoping sweep)
- Funder portfolio and photo reads scoped by project membership; VIEWER rows grant nothing; storage routes check role. Every route except the public health probe was checked for a user check.
- Open (by design, not bugs): admin sits in every operational role list; there is no read-only leadership role and no separate finance role (five roles only).

## Done (notifications: API, schema and tests; no UI)
- `/api/notifications` (inbox with paging and `since` for catching up offline, unread count, mark read, preferences, push public key, subscribe and unsubscribe). Events: field update received, ready for review, changes asked for, verified, blocker raised/sorted, expense queried, report issued, funder question/reply, daily digest. Worker delivers by push and email. Migration `20261209190000_notifications`. `.env.example` has the new settings.
## Next
- Generate VAPID keys and pick an SMTP provider; PWA service worker and inbox screens (UI, later); more events (instalment overdue, report due soon).

## Done (quieter notification delivery)
- Email only for important kinds and only when push did not reach the person; only fresh messages (last hour) are sent; unconfigured channels are marked skipped, so no backlog on first setup. No schema change, no UI.

## Done (pagination)
- Paged: projects, funders, a project's updates, sites, reports, comments, first-check queue, review queue, spending queue, field agent's own updates, photos, funder reports. Shared `pageQuerySchema`, `apps/api/src/lib/pagination.ts`, OpenAPI documents `limit`/`cursor`/`q`. 11 new tests. No schema change, no UI.
- Note for the UI: lists now return at most 50 rows by default; screens must follow `page.nextCursor`.

## Done (email templates)
- HTML + text emails with a Nirmaan header, per-kind button and label, a list-style daily digest. Logo and brand colours can be dropped into `email-template.ts` later (neutral teal text header for now).

## Done (Azure sandbox scripts and live API docs)
- `deploy/azure/` scripts and `docs/DEPLOY-AZURE.md`; `tools` Docker target with migrate and seed tasks; `SEED_PASSWORD` for demo accounts; Swagger UI at `/api/docs/` when `ENABLE_API_DOCS=true`.
## Next
- First real run against a subscription (fix whatever it finds); then the web app, a custom domain and GitHub Actions deployment.

## Done (req2 R0 schema and contracts)

- Re-checked G1–G16 against `906cdad` plus the req2 docs. Main had no opportunity pipeline, proposals, change requests, interactions, escalation inbox, teams, oversight flags, tasks, calendar or tracker importer. In particular, there was no old ChangeRequest data or admin decision endpoint. Main already had activity CRUD and submission status/evidence, spending linked to milestones, Ops first checks and Partnerships review, partner creation for manager roles, manual report dues, immutable snapshots and portal issuance, and the field and donor APIs. Admin still has operational permissions. Reporting supported monthly and quarterly frequencies.
- Added the req2 models, enum values, cadence, activity and expense links, and report workflow fields in one additive migration, `20261209200000_nirmaan_workflow`. Verified a legacy issued report retains its frozen JSON and issue row and defaults to FINALISED.
- Exported strict shared inputs, query schemas, DTOs, transition guards and feature-flag defaults. Added real-Postgres contract coverage, including project membership denial, and an idempotent audited workflow seed wired into `npm run db:seed`.

## Next (req2 feature lanes)

- **R1** Use the opportunity, proposal and donor-decision schemas. Scope Ops reads and responses to their assigned rounds. Create and dispatch versioned proposals, export PDF/DOCX, and convert approved proposals with funding and cadence.
- **R2** Build the requests module from scratch. Lock the request, insert the donor decision, update the status and affected plan, and audit it all in one transaction. Validate that expense and request links resolve to the same project. Implement line-item costs and oversight flags.
- **R3** Implement interactions, acknowledgements and escalations. Scope both anchors when present, validate linked records and recipients, and reuse notifications and Blob uploads.
- **R4** Wire team assignment, reporting cadence and workflow, reminders, tracker import, and admin permissions. Use immutable report versions and guard issue/publication until finalisation. Apply the shared feature flags at the server boundaries in the API and web. The documented KPI target guard on admin-only changes after verified progress still needs a policy decision alongside admin role narrowing.
- **R5/R6** Build the screens and lifecycle demo. Each feature lane owns its route happy-path and permission-denied tests.

## Known gaps (req2 R0)

- Workflow API routes, app flag enforcement, a calendar, task tracking inside line items and UI are pending. The meeting's optional inbound email capture and the exact proposal template still need product input.

## Verification and delivery (req2 R0)

- Passed `npm ci`, Prisma generation and deploy, workspace typecheck, lint, all 200 tests against PostgreSQL 16, E2E TypeScript compilation, and the production build. Two `db:seed` runs produced 7 opportunities, 5 change requests, 3 interactions and acknowledgements, 1 open escalation and 2 teams.
- GitHub rejected the push to `claude/req2-r0` with HTTP 403 because the runner's GitHub app has no access to the repository. The R0 commit is packaged in a Git bundle based on `claude/req2-base`. The PR is pending repository access.

## Done (req2 R1 pipeline API)

- Re-checked G1–G16 against `906cdad` and the R0 changes on this branch. Main had project funding, activities, manual report dues, report PDFs and notifications. It had no opportunity, feasibility, proposal, donor-decision, change-request, interaction, escalation, task or calendar routes. R0 added the required models and contracts. R1 adds the G1–G3 routes and uses the existing project and Blob services.
- Added role-scoped opportunity CRUD and donor filtering, numbered feasibility requests and history, append-only proposal versions and PDF/DOCX exports, dispatch recording, and donor decisions with private PDF/image evidence. All workflow writes are audited. Feasibility, dispatch and donor decision handoffs go to the existing inbox.
- Conversion creates a funded project, membership, milestones, budgeted activities, grant instalments and cadence in one transaction. Repeated conversion returns the existing project. R1 uses the R0 migration as supplied.
- Verified all 13 migrations on empty PostgreSQL 16. Smoked the API with seeded accounts and Azurite, including role checks, both exports, approval and rejection, dispatch of a stale version refused, grant capacity rollback, concurrent conversion, evidence retrieval and notifications.

## Next (req2 R1 handoff)

- R5 wires the pipeline screens and the `/opportunities/:id` inbox links. R4 consumes the project cadence when generating report dues. R6 adds the integrated journey and access checks.
- Proposal exports use a generic template pending a sample from Nirmaan. In-app and push handoffs use the existing inbox event type and delivery rules. Dedicated pipeline event kinds and any email policy changes can be coordinated across lanes.

## Checks and delivery (req2 R1)

- Passed `npm ci`, Prisma generate, workspace and E2E typecheck, lint, the API production build, OpenAPI generation and migration deploy on empty PostgreSQL. Both smoke runs also passed against the built API. Speed mode kept the full test suite out of this run.
- GitHub denied the lane-branch push with HTTP 403. The verified lane commit is packaged as a Git bundle against `claude/req2f-r0` for the integration handoff.
