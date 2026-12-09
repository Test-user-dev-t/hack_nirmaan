# PROGRESS

Last updated: 2026-12-09 (by: AI)

## Status snapshot
Phase: Requirements lanes R0–R5 are integrated on `claude/req-integration`. Lane R6 exercises the three staff roles and the full donor requirement-to-report lifecycle.

## Lane R7C

- Merged `origin/main` into the requirements integration base. Kept the requirements navigation and flows alongside the updated dashboard, theme, notifications and portfolio views.
- Added the membership-scoped report status grid with financial year, vertical and partnership manager filters. The Excel export keeps the tracker’s project columns and Yes, No and Not Applicable values, with separate month and quarter columns and due or sent dates in notes.
- The existing reminders job generates cadence dues and sends audited, deduplicated 7-day, 2-day and overdue alerts to project Operations and Partnerships staff. The grid recognises both sent workflow versions and legacy report issues.
- Added a synthetic tracker fixture and PostgreSQL coverage for all three cadences, authorisation, Excel exports and reminder delivery. All requested checks passed, including 201 API, 110 web and 21 shared tests. A 390 px Chromium check verified keyboard filtering, the sticky project column and the Excel download.
- Next for R7A: map imported verticals and report obligations to the existing programme and report due records. Imported tracker ticks do not constitute recorded sends.
- Git metadata in the workspace is read-only. The merge and lane commit use writable Git metadata. GitHub rejected the lane branch push with HTTP 403, so PR creation is blocked. The lane is available as a verified Git bundle.
## Lane R7B

- Added read-time line-item RAG, a project roll-up, and a staff-scoped Master Dashboard replacement at `GET /api/portfolio/rag`. The dashboard links to `/portfolio/health` for vertical counts, donor and district filters, and reasons on red or amber projects.
- Added a synthetic workbook covering the six tracker verticals, Master Dashboard and Reports Status layout. The merge keeps the Excel seeder available through `EXCEL_SEED_FILE` and removes main's workbook from the tree after finding rows shared with the private tracker.
- Verified dependency installation, Prisma generation, workspace and Playwright typechecks, lint, and the production web build. Vitest passed 199 API tests on PostgreSQL 16, 110 web tests and 38 shared tests. Chromium verified filter and keyboard drill-down at phone width, no horizontal overflow at 320 or 390 px, and no axe WCAG A/AA violations in light or dark mode.
- R7A will supply the imported programme, district, due date and update history through the existing project and activity relations. R7C can reuse the synthetic Reports Status tab.
- Publishing is blocked by GitHub HTTP 403. The merge and lane commits are available in `REQ-R7B.bundle`. The original workbook is already present in main's Git history.

## Lane R6

- Added a 12-stage, phone-width Playwright journey and updated the demo walkthrough for Partnership, Operations, and Admin with `FEATURE_DONOR_PORTAL=false`.
- Operations can create an owned line item with its start date, due date, and planned INR amount in one audited write. The owner selector submits the user's identifier from the project members endpoint.
- Project form actions use the server API URL, forward the signed-in user's cookie, and strip React action metadata before submitting JSON.
- The demo seed now generates its report pair through the Operations and Partnership workflow. Project conversations reload after logging an interaction or acknowledging one so the UI shows the persisted entry.
- Saving a new change request opens the persisted request detail for the Operations-to-Partnership handoff.
- Conversation and calendar filter links load the requested view through browser navigation.
- Extended the PostgreSQL API checks across opportunities, proposals, requests, budgets, oversight, interactions, escalations, teams, and report workflow. They exercise permitted users, wrong roles, non-members, and administrator oversight permissions.
- Verification passed for dependency installation, Prisma generation, typecheck, lint, the production web build, and Playwright typecheck. Vitest passed 195 API tests on PostgreSQL 16, 110 web tests, and 21 shared tests. The full Chromium run passed 34 of 35, including the lifecycle. The conversation filter failure passed on the final build, along with the calendar filter regression. Both demo seed runs succeeded on a fresh database.
- Next: enforce the donor flag on legacy portal routes and add a direct change-request read and request-scoped evidence links.
- Publishing is blocked by GitHub's HTTP 403 on branch pushes from this environment. `origin/main` is already included in the integration base.

## Done
- Lane R4A narrows admins to organisation-wide oversight and account administration. Partnership and Operations own operational writes, and admin screens retain read-only project, partner, finance, and review data. The legacy change-request decision route remains for R2. All requested checks passed, including 168 API tests against PostgreSQL. The API route suite covers successful operational writes, admin denials, and admin reads without project membership. All 33 Playwright cases passed across the initial run and targeted reruns after the accessibility and navigation timeouts were updated.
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
- Stitch screen alignment: applied the `stitch_nirmaan_impacthub_platform` warm-neutral / forest-green tokens, light navigation rail, desktop breadcrumb and search bar, wider 1440px content frame, matching sign-in treatment, and a workspace header with horizontally scrollable project tabs. Existing routes continue to use API-backed project and progress data.
- CSR activity and progress workflow: added audited activity planning with project-member owners, due dates, sites, and expected evidence; milestone status now reflects latest approved activity updates. Added a CSV/XLSX project-plan importer with column mapping, validation preview, error-row download, duplicate handling, and an audit record; imported progress still uses submit/review. Added persisted in-app notifications for submissions, reviews, comments, blockers, assignments, and daily reminders, plus 30-second data refresh in the signed-in workspace. Applied the notification migration locally.
- Verification for the CSR workflow: `npm run typecheck`, `npm run lint`, and `npm run build` pass. The production build no longer needs network access for Google Fonts. Local development stack is running at `http://localhost:3000`.
- PWA and interaction polish: added the installable manifest, 192/512 app icons, install prompt controls, a safe offline fallback and connection notice; no private pages or API data are cached. Added per-link pending indicators, notification loading feedback, and spinner states for sign-in, sign-out, and blocker resolution. Existing entrance/menu/toast motion respects reduced-motion preferences.
- Official Nirmaan branding: replaced the temporary ImpactHub mark with the Nirmaan.org wordmark and favicon; primary controls, charts, login, report, PWA chrome, and neutral surfaces now use the public site's blue/cyan/yellow and white/gray palette.
- Field coordinator and funder roles, API and schema only (`feat/18-roles`): expand-only migration `20261209070115_field_and_donor_roles` (`FIELD` project role, `siteId` on member/submission/expense, `submissionId` on expense, `partner_contact`, append-only `report_issue`, partial unique indexes, FIELD-needs-site check); `field` and `donor` user roles; global route boundary (donors read-only, outside roles only reach their own surface); `/api/field/*` (today, site-scoped updates, own history, corrections), `/api/donor/*` (overview, project, issued reports, redacted downloads), `POST /api/reports/:snapshotId/issue`, admin `/api/people`; demo seed with two coordinators, two funder contacts and one issued + one unissued report. Checked by hand against the live API.
- CSR audit & governance controls, schema and API only (`feat/19-csr-governance`): expand-only migration `20261209073000_csr_audit_and_governance` (`user.disabledAt`/`disabledReason`/`disabledById`, `audit_log.ipAddress`/`userAgent` + actor index, immutable `audit_log_append_only` trigger, DB-level `review_maker_checker` trigger forbidding self-reviews); session + sign-in blocking for disabled accounts (`databaseHooks.session.create.before`, `resolveSession`); runtime maker-checker guard in `createReview` and `listReviewQueue`; expanded admin `/api/people` (create staff, role changes with last-admin/self guards, soft disable/enable with immediate session revocation, donor contact revoke); project team governance (`GET/POST/DELETE /api/projects/:id/members`); admin read-only audit feed (`GET /api/audit`); updated `seed.ts` (reset disabled state on core demo logins) and `seed-roles.ts` (added `compliance@nirman.org`, disabled `former.ops@nirman.org`, and initial governance audit entries). Applied migrations, ran `db:seed` + `db:seed:demo` idempotently, and verified live Postgres endpoints/triggers. Tests and web UI updates deferred per user request.
- UI refresh: refined shared page headers, cards, tables, forms, stats and empty states across the screens; added persistent collapsible navigation, dark appearance, larger-text controls and a data-backed dashboard journey. Zero approved outcome values are not presented as impact. Code review only; tests, lint and screenshots were skipped at the user's request.

- Lane M1 merged the main and five-role backends into the Stitch workspace. The five roles have scoped navigation and dedicated workflows. Calendar has date and event-type filters, and the old report-calendar URL opens the report filter. The API launcher now uses the Windows shell on Windows.
- The Stitch shell, sign-in layout and dashboard components use blue, yellow and white. The project workspace keeps scrolling tabs and adds commitments, evidence, history, report scheduling and activity discussion views.
- Tested the merged migrations on clean PostgreSQL 16 and on databases from both source branches. Existing inbox messages retained their IDs, links and read status. Verified both demo seeds, API permissions and the notification inbox against Postgres. All requested checks pass, including 149 API tests and 76 web tests. All 32 Playwright tests passed. Nineteen mobile views across the five roles passed the axe and layout checks at a 390-pixel viewport, and the mobile menu returned keyboard focus.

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
6. Continue matching the Stitch references on secondary screens and validate import mapping with a real Nirmaan spreadsheet.

## Blockers / waiting on
- The GitHub integration returns 403 for the R4A branch push and PR creation. The merge and lane commits are available in a verified local Git bundle.
- Lane M1 PR publication is blocked by GitHub denying the push to `claude/final` with HTTP 403.
- Same-page navigation regression on `feat/ui-foundation`: project tab links (and sometimes a refresh after saving) are dropped by the client router; `main` is fine (15/15), first bad commit 834ef60. Parked by the user; agy's PR #32 (refresh retry) is open and unmerged
- Main added API pagination. Some portfolio, dashboard and review views still make one API call per row and should be measured against production-sized data.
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
- R4A superseded the prior admin operational permissions. The app still has five roles.

## Done (notifications: API, schema and tests; no UI)
- `/api/notifications` (inbox with paging and `since` for catching up offline, unread count, mark read, preferences, push public key, subscribe and unsubscribe). Events: field update received, ready for review, changes asked for, verified, blocker raised/sorted, expense queried, report issued, funder question/reply, daily digest. Worker delivers by push and email. Migration `20261209190000_notifications`. `.env.example` has the new settings.
## Next
- Generate VAPID keys and pick an SMTP provider; PWA service worker and inbox screens (UI, later); more events (instalment overdue, report due soon).

## Done (quieter notification delivery)
- Email only for important kinds and only when push did not reach the person; only fresh messages (last hour) are sent; unconfigured channels are marked skipped, so no backlog on first setup. No schema change, no UI.

## Done (pagination)
- Paged: projects, funders, a project's updates, sites, reports, comments, first-check queue, review queue, spending queue, field agent's own updates, photos, funder reports. Shared `pageQuerySchema`, `apps/api/src/lib/pagination.ts`, OpenAPI documents `limit`/`cursor`/`q`. 11 new tests. No schema change, no UI.
- Note for the UI: lists now return at most 50 rows by default; screens must follow `page.nextCursor`.

## Lane R0

- Added the schema, migration, shared Zod contracts and audited seed examples for the seven opportunity stages and the project workflows from the Nirmaan meeting.
- Verified migration deployment on fresh PostgreSQL 16 and the status backfill on a pre-R0 database with approved, rejected and pending requests. Running the seed twice produced seven opportunities and seven opportunity creation audit entries.
- All requested checks passed, with 165 API tests, 76 web tests and 21 shared tests.
- Next, R1–R4 implement the API workflows and feature-flag enforcement, R5 connects the screens, and R6 runs the integrated journey. The demo donor decisions use illustrative Blob keys.
- Blocker for opening the PR. GitHub rejected the lane branch push with HTTP 403. The merged branch is available as a Git bundle.
## Done (email templates)
- HTML + text emails with a Nirmaan header, per-kind button and label, a list-style daily digest. Logo and brand colours can be dropped into `email-template.ts` later (neutral teal text header for now).

## Done (Azure sandbox scripts and live API docs)
- `deploy/azure/` scripts and `docs/DEPLOY-AZURE.md`; `tools` Docker target with migrate and seed tasks; `SEED_PASSWORD` for demo accounts; Swagger UI at `/api/docs/` when `ENABLE_API_DOCS=true`.
## Next
- R2 owns the change-request approval handoff. R0 owns demo seed cleanup for historical operational rows attributed to admin.
- First real run against a subscription (fix whatever it finds); then the web app, a custom domain and GitHub Actions deployment.

## Lane R2

- Change requests now follow Ops or Partnerships → Partnerships forwards → Partnerships records the donor decision. Approved budget increases and date extensions update the linked activity in the same transaction. Existing administrative decisions remain visible in request history.
- Staff with project access can read planned and actual INR totals at `GET /api/projects/:id/budget`. Ops and Partnerships can set, edit or clear an activity's start date and budget at `PATCH /api/projects/:id/budget/activities/:activityId`. Expenses can link to an activity, and corrections keep that link unless explicitly replaced.
- Admin oversight flags cover budget warnings and overruns, spending without evidence, repeated change requests, overdue reports, and outstanding expense queries.
- Verification passed on PostgreSQL 16, with all 17 migrations applied, 169 API tests, 76 web tests and 21 shared tests. Install, Prisma generation, lint, typecheck, Playwright typecheck and the web production build passed.
- Next: connect the web forms and oversight page, refresh the OpenAPI and demo journey, and connect attachment viewing. The existing activity create and edit routes are outside R2's file scope.
- GitHub blocked the R2 branch push with HTTP 403. The PR remains pending and the committed merge and lane changes are available in a Git bundle.
## Lane R3

- Added project and opportunity interaction logs with filters, private image attachments and one-time mention acknowledgements. Added escalation creation by project staff, a project history for both teams, an admin inbox and one-time resolution. The existing inbox delivers alerts, and the audit log records the changes.
- Verified all requested checks, including 173 API tests against PostgreSQL 16, 76 web tests, 21 shared tests and a live Azurite upload and download through an interaction.
- Next, R5 connects the conversation and escalation screens, and R6 verifies the integrated journey. Storage currently accepts JPEG, PNG and WebP. Email forwarding is deferred by the requirements plan.
- PR blocked by GitHub HTTP 403 on the lane branch push. The commit is available as a Git bundle based on `claude/req-r0`.
## Lane R4

- Added admin team management and staff team and job-title assignment. Added Operations report drafting and submission, Partnerships finalisation and sent-date recording, and cadence-generated report dues for projects and grants.
- Added Excel line-item preview and commit. The importer creates activity plans and sends spreadsheet statuses through the existing Partnership review queue.
- Report reminder logic covers seven days, two days, and overdue. The integration lane needs to call it from the existing daily worker so reminders run automatically and proposal-derived cadences are reconciled.
- Next, connect the R4 endpoints to the admin and project screens, and exercise them in the integrated Playwright journey.
- GitHub rejected the lane branch push with HTTP 403, which blocked opening the PR. The merged branch is available as `REQ-R4.bundle`.
## Lane R5B

- Added project Budget, Line items and Conversation tabs, the acknowledgement dashboard widget, and project escalation. Change requests now show the donor decision timeline and provide Partnerships with forwarding and evidence-backed decision forms.
- Operations saves and submits a report draft. Partnerships finalises the submitted version and records when it was sent. The review queue uses “Accept for donor report”.
- Verification passed for dependency installation, Prisma generation, typecheck, lint, 88 web tests, 21 shared tests, the Playwright typecheck, and the production web build. The API suite passed 183 tests on PostgreSQL 16 with R2, R3 and R4 merged in a separate test checkout. Three Playwright journeys exercised change requests, project communication and donor reports. Browser smoke tests also passed axe WCAG 2.1 AA checks at 390 px.
- Next for R2: expose a direct change request read and request-scoped attachment links for project members. Next for R6: run the full lifecycle with the other UI lane and Admin escalation resolution.
- GitHub rejected branch publishing with HTTP 403. The lane is available in the verified Git bundle `REQ-R5B.bundle`.

## Done (Excel tracker seed, no API or schema change)
- `npm run db:seed:excel` (after `db:migrate` and `db:seed`) loads Nirmaan's sample tracker (`apps/api/prisma/data/nirmaan-tracker-sample.xlsx`) through `apps/api/prisma/seed-excel/`: 160 projects in 7 programmes, 91 partners, 592 sites, 136 people, 1,043 milestones, 2,502 activities, 190 KPIs, 521 approved monthly updates, 306 notes (10 blockers), 416 report dues. Runs once per database (audit-log marker), in one transaction, never in production. `EXCEL_SEED_DRY_RUN=1` shows what it would do.
- On the local database the dashboard reads 135 on track, 10 stale, 9 overdue, 9 behind plan.
- Left out (no table yet): Events, Volunteering, Team tracker. Money is not in the tracker (grants are ₹0).
## Next
- UI rebuild against this data. If wanted: run the Excel seed on the Azure sandbox (tools image), and an import screen for real trackers.

## Done (UI v2 from scratch, web only, no API or schema change; `feat/ui-v2`)
- Design system in `apps/web/src/app/globals.css`: light and dark colour tokens (`bg-canvas`, `bg-surface`, `text-ink`, `brand`, `ok/warn/bad/info/quiet`), a serif display face for headings, tabular figures, motion that switches off for reduced motion, print rules. Older screens follow dark mode through remapped colour scales.
- Theme: Light, Dark or Same as device (`next-themes`, no flash, saved per browser); switch in the top bar, the account menu and on the sign-in page.
- App identity: tab icon (light and dark), Apple touch icon, install file with icons and shortcuts, share card, browser bar colour per theme, page titles "Page · Nirmaan ImpactHub", not indexed by search engines.
- Shell: light sidebar with search (Ctrl K) and account menu, sticky top bar, phone bottom bar (48 px targets, safe areas), offline notice, toasts on `sonner` (errors stay until dismissed).
- Notifications: bell with unread count (every minute and on focus), count in the tab title, side panel grouped New and Earlier, mark one or all as read.
- Error, not-found and whole-app failure screens in plain words, with a retry and a reference to quote.
- Dashboard (`/dashboard`): figures first, never every project. Four headline tiles, needs attention (top 6 with the reason), portfolio health bar linking to filtered lists, targets counted by how far along they are (never averaged), last-update freshness, review queue or recent updates. Page weight went from about 5 MB to 134 KB.
- Projects (`/projects`): search, status chips with counts, state filter, sort, Table / Cards / Board views, 24 per page with numbered pages; all in the address so views can be shared; long names truncate instead of overflowing; phones get cards, not a sideways table.
- Not done: tests and Playwright (deferred by the user), screenshots.
## Next
- Restyle the remaining screens to the new tokens (project page, update form, review queue, partners, reports). Then the funder view.
- API gaps found: no programme on dashboard rows (so no breakdown by programme), and no paged list with health (the projects page joins the summary to the paged list in the browser; fine at 160 projects, needs an endpoint at a few thousand).
