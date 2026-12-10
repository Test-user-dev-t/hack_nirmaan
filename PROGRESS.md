# PROGRESS

Last updated: 2026-12-10 (by: AI)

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

## Done (Nirmaan ImpactHub UI redesign, `feat/ui-impacthub`)
- Plan recorded in `docs/UI_REDESIGN_PLAN.md`.
- Design system & Radix primitives: warm stone canvas (`#F7F6F2`), crisp hairline surfaces, Nirmaan civic blue (`#1D4ED8`), dark theme + large-text controls, `JetBrains_Mono` tabular numbers, accessible `@radix-ui/react-dialog` (`Drawer`/`Dialog`), `@radix-ui/react-popover`, `@radix-ui/react-tooltip`, `ViewSwitcher`, `Skeleton`, 4-number `KpiBulletBar`, and dual-denominator `MoneyComparisonBar`.
- Role-scoped shell & navigation: collapsible persisted sidebar, `NotificationBell` drawer (`/api/notifications*` + delivery preferences), `CommandPalette` (role-gated + keyboard shortcuts `o/t/x`), password show/hide and `homePathFor(role)` login routing, 5-role `/forbidden` guide.
- Dedicated role workspaces wired cleanly to OpenAPI endpoints: Partnership Command Center (`/dashboard`), Operations Workspace (`/ops` with first-check queue & escalation alerts), mobile-first Field Coordinator App (`/field` with per-file SAS upload/retry, consent toggle, localStorage draft recovery, idempotent `clientId`, blockers), and Funder Portal (`/portal` with strict financial redaction when `!canSeeFinancials`, issued reports, acknowledgements, and Q&A drawer).
- Connected CSR operations across all screens: Projects Table/Card switcher + cursor pagination + Programme Template instantiation, Milestones Sites & Activities setup with Milestone Board view switcher (`DeliverySection`), role-aware project Team Management (`/members`), Funds (`MoneyComparisonBar`, bill verification status & `ExpenseCheckControls`), Reports (`ReportDuesPanel`, `ReportIssueControls` for funder issuing & Q&A), Reviews (tabs for Final Reviews, Field First-Checks, Expense Bills), Partners & Grants (`FunderPortfolio`, `FUND_ORIGIN_LABELS`, unit economics, `GrantInstalmentsPanel`), Programmes (`/programs` + live cross-project `/rollup`), unified Action Inbox (`/inbox`), cross-project Schedule & Calendar (`/calendar` Agenda + Month Grid), and Administration (`/admin` People & Access, Catalog Masters, Audit Log + Diff Inspector Drawer).
- Converted bottom/aside stacked creation forms on Partners, Partner Detail, Grant Detail, Project Funds, Project Milestones, Project KPIs, and Project Sites/Activities into slide-over `FormDrawerButton` Drawers.
- Fixed `/login` Show/Hide accessible mismatch, restored `Save decision` button label in `QueueDecision`, removed duplicate narrative note quote in `ReportStory`, and applied all pending local Prisma migrations.
- Verified with `npm run lint` (0 errors, 0 warnings), `npm run typecheck`, `npm test -w @nirman/web` (5 files, 18 tests), and `npm run build -w apps/web` (22 routes compiled cleanly).

## Next (after `feat/ui-impacthub` merge)
- Re-run full Playwright + Axe suite (`npm run test:e2e`) when ready for final regression check before merging PR #61.

## Done (lane U5)

- Photo upload links grant create access for five minutes. Verification records the Blob ETag in the audit log and confirmation rejects a changed revision.
- The existing worker checks hourly for abandoned uploads aged 24 hours or more. It expires unused links, deletes abandoned blobs, and keeps verified uploads and referenced evidence. The worker needs the same `AZURE_STORAGE_CONNECTION_STRING` and `AZURE_STORAGE_CONTAINER` as the API. The default Compose worker does not yet receive these variables.
- The API production dependency stage installs the API and shared workspaces with development, optional, and peer dependencies omitted. The Linux dependency tree shrank from 823 MiB to 245 MiB. Image size awaits a Docker daemon.
## Done (lane U4)

- The existing daily worker adds overdue instalments and report reminders at 7 days, 2 days and after the due date to the inbox and push queue. Events are deduplicated per recipient and day, and new inbox events are audited.
- Admins and partnership staff with access to every linked project can download an April–March utilisation certificate from a grant page in PDF or Excel. Both formats show net receipts, approved spending by category and the resulting balance.
- Spending on co-funded projects has no grant assignment. The certificate flags excluded approved spending and labels the balance before any share of it.
- Verified with the requested checks, 159 API tests against migrated Postgres, and both keyboard-operated downloads at 390 px.
- PR publication is pending because GitHub returned HTTP 403 for the lane branch push.
## Done (lane U3)
- Project pages return read-time health, programme, health counts and a next cursor. Search, programme, state, health and sort run on the API.
- The dashboard uses the same health inputs and shows health counts by programme, including projects with no programme.
- Verified against migrated PostgreSQL and checked filtering, cursor pagination and the programme drill-down in Chromium at 390 px. Full Playwright regression coverage is tracked in lane U6.
- PR pending. GitHub denied the `claude/uif-u3` branch push with HTTP 403.
## Done (lane U1)
- Added the project member candidates endpoint with paged name and email search. It applies the assignment role rules and excludes disabled accounts and people already on the project.
- The Team tab uses the same picker for admin, partnership and operations. Field assignments still require an active project site.
- Verified 11 new Postgres-backed route tests and the Team picker at 390 px with keyboard navigation. Next, review the lane against `claude/ui-impacthub-final`. GitHub denied the branch push from this session, so the PR is pending.
## Done (lane U2)

- Fixed the project route sign-in fixture to forward the real Better Auth session cookie on Supertest's loopback HTTP transport, including when the configured auth origin uses HTTPS.
- Added Postgres-backed tests for maker-checker, account management and session revocation, audit immutability and read access, project membership, field updates and blockers, and donor reports and feedback. Project-scoped tests include access denials.
- Fixed concurrent admin demotion, last active Partnership Manager counts, and donor download access ordering and financial redaction. No migrations or dependencies were added.
- Local checks passed with 174 API tests, 18 web tests, 12 shared tests and 13 existing web lint warnings. Lane U6 covers the browser journeys.
- PR publication is blocked by GitHub write access in this session.
## Done (lane U6)

- Added keyboard and axe coverage for Action Inbox, Calendar, all three Administration tabs, Operations, Field at 390 px, the impact-only Funder Portal, and Programmes. Added direct-navigation refusal checks for all five roles.
- Fixed contrast in the calendar and admin screens, keyboard navigation in admin tabs and audit details, field spending labels and photo-picker focus, notification badge naming, and drawer focus restoration.
- Verified 29 Playwright tests against the seeded Express, Postgres, and Azurite stack, plus 155 API tests in a separate migrated database, 18 web tests, and 12 shared tests. Dependency install, Prisma generation, type checking, lint, and the web build passed.
- Next, publish the lane branch and open its PR against `claude/ui-impacthub-final`. GitHub rejected the branch push from this session. Manual screen-reader and cross-browser checks remain open.

## Done (report wording edited in place, `claude/ui-impacthub-final`)
- On the report preview, staff (admin, partnership) change wording where it stands: report title, summary, a note under any section, a comment per KPI, photo captions, and "Next steps". They can leave out any section or photo. Figures stay approved data only and cannot be edited.
- "Preview PDF" draws the PDF with the edits without saving (`POST /api/projects/:id/reports/preview-pdf`). Unsaved edits are kept as a draft in the browser per project and period.
- Generating freezes the edits in the snapshot (`dataJson.edits`, template version 3), so PDF, Excel (Summary, Comments and Photos sheets) and screen match. A frozen report has "Edit as a new version", which opens the generator with the same period and wording; the old version is unchanged.
- No schema change. Tests: 3 API tests (edits frozen and cleaned, figures untouched, validation, preview permission) and a Playwright journey with axe.

## Done (lane V1)

- Grouped staff navigation by workflow, added role-scoped waiting badges and a phone bottom bar, and kept account identity visible with the sidebar collapsed.
- Put actionable work first on the three staff dashboards, followed by portfolio health and role-specific figures. First checks and expense bills open from the dashboard. Overdue reports and unstaffed sites link to the project's Reports and Team tabs.
- Polished sign-in and documented patterns for headers, mobile lists, focus and loading, empty and error states. Added API scope tests and keyboard and axe coverage for each staff role at its main entry point.
- Next: review against `claude/ui-impacthub-final`. The Reports and Team tabs could accept an obligation ID or site ID from dashboard links so the destination can focus the exact record.
- Verified with dependency install, Prisma generation, type checking, lint, 202 API tests in migrated Postgres, 20 web tests, 12 shared tests, 33 Chromium journeys against the separate seeded Postgres and Azurite stack, and the web build. A sample bill opened through a read-only Azurite link.
- PR publishing is blocked. GitHub returned HTTP 403 when pushing the lane branch.
## Done (lane V6)

- Administration has a searchable People directory with role and status filters, account invitations, guarded access changes, and project assignments. Catalog covers expense categories and report types. Audit supports date, actor, entity and action filters, changed-field details and filtered CSV download.
- Project Team groups members by role and field coordinators by site. The existing candidate picker and membership guards drive assignment.
- Action Inbox groups live queues and alerts, opens the relevant record, and records bill checks, field first-checks and alert reads. Calendar shows milestones, dated activities, report dues and grant instalments with project and type filters.
- Dependency install, Prisma generation, typecheck, lint, production web build and PostgreSQL-backed workspace tests passed. Verified 203 API tests, 20 web tests, 12 shared tests, and all 33 Playwright tests against the seeded stack, including 390 px workflows and axe.
- Next, publish the lane PR against `claude/ui-impacthub-final`. GitHub rejected the branch push with HTTP 403, and the connected GitHub write tool requires approval unavailable in this session. The shell lane is requested to sync unread state between the inbox and bell. The existing invite flow requires the admin to share temporary credentials directly.
## Done (lane V5)

- The funder home leads with reports to acknowledge and replies from Nirmaan. Each funded project shows its own verified progress by indicator type and its latest issued report.
- Project pages show milestones, verified results, consented photos, and paged issued reports. Financial access controls grant amounts, receipts, and bill-verified project spending.
- The printable report reader uses the redacted frozen snapshot and includes PDF and Excel downloads, acknowledgement, and the report conversation. Playwright covers the impact-only workflow at 390 px with keyboard and axe checks.
- Next, publish the portal response contracts in shared types and OpenAPI. Frozen spending figures keep the values from issuance. Older snapshots lack bill-check provenance. Replies remain available until a follow-up is sent.
- Verification passed for the install, Prisma generation, type checking, lint, web build, 199 API tests against migrated Postgres, 18 web tests, 12 shared tests, and all 31 Playwright tests against a separately seeded Postgres and Azurite stack. GitHub denied the lane branch push with HTTP 403, so PR publication is pending.
## Done (lane V4)

- Field Today shows the assigned site, unfinished activities due by Sunday, overdue activities, the latest review status, and a primary update action. The five-step form shows approved site figures, activity status, notes and spending, photos, and a review before sending.
- Drafts keep photos and consent choices in IndexedDB. Queued updates and corrections replay with the same client ID when the field page is open online. History shows reviewer feedback and correction status. Blockers support one private photo and show whether the issue was resolved. The field inbox shows review and site notifications.
- Verified dependency install, Prisma generation, typecheck, lint, web build, 198 Postgres API tests, 32 web and shared unit tests, and all 32 Playwright tests on a separately seeded database with Azurite. The field checks include keyboard and axe coverage at 360 and 390 px.
- Next: surface blocker photos in staff triage after adding a project-scoped read path there. A correction can include newly attached photos. Earlier photos stay with the original update. Site selection stays within the current single-site field scope.
- V6 request: populated alerts in the staff Action Inbox have an invalid `aria-label` on the unread dot and low-contrast timestamps. The field Playwright journey runs after the seeded screen checks because it sends real staff notifications.
- PR publication is blocked by GitHub write access in this session. The changes are based on `claude/ui-impacthub-final`.
## Done (lane V3)

- Operations now opens an oldest-first work queue with inline first checks, field blocker resolution and coordinator assignment. Overdue work and queried expenses link to the corresponding project rows.
- Project pages lead with health, the next milestone and waiting work. Overview shows recent updates and blockers. Plan groups milestones, sites, activities and KPI targets, with legacy links preserved.
- Progress has a guided browser draft, the last approved KPI values, an explanation for lower cumulative figures, and photo consent and upload progress. Funds uses the live category catalog, private bills, finance-check status and append-only corrections.
- Verified dependency install, Prisma generation, type checking, lint, the web build, 201 API tests against migrated Postgres, 18 web tests, 12 shared tests and all 33 Playwright tests against a separate seeded Postgres and Azurite stack. The operations browser journeys include 390 px layouts, keyboard controls and axe checks.
- Uses the existing schema and dependencies. GitHub returned HTTP 403 for the branch push and PR creation. Next, publish the lane against `claude/ui-impacthub-final` with repository write access.
## Done (lane V2)

- Added the funder timeline, grant instalment receipts, and a cross-project Reports due list. A deadline opens the existing wording editor for its period, and the timeline links issued reports and unanswered funder questions to their next action.
- Final reviews filter by project, programme and age. Keyboard shortcuts choose one update and one decision at a time. Figures compare with the last approved value for each KPI and site.
- Programme templates have labelled KPI and milestone sections. Roll-ups show achieved and target figures by KPI type.
- Verified 32 Playwright tests against the seeded standalone web, Postgres and Azurite stack, including the 390 px workflow and axe checks. All 204 API tests passed against a separate migrated Postgres database. Dependency install, Prisma generation, type checking, lint, web unit tests and the web build also passed.
- Next, publish the lane PR against `claude/ui-impacthub-final`. GitHub denied the branch push with HTTP 403. The Reports due page is linked from Partners and project Reports for the shell lane to pick up.
