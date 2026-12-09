# DECISIONS

One line per decision. Newest at the bottom. Do not reverse without a team discussion and a new line here.

| Date | Decision | Why |
| --- | --- | --- |
| 2026-11-30 | Modular monolith on Next.js + Postgres + Docker Compose on one Azure VM | Simple to run and hand over; no need for microservices at NGO scale |
| 2026-11-30 | Better Auth org roles plus our own `project_members` table, checked on the server | Org roles alone cannot restrict a user to specific projects |
| 2026-11-30 | Selective append-only: commitments versioned; KPI/finance submissions and reviews append-only | Gives audit trail, change history and reproducible reports without event sourcing |
| 2026-11-30 | Verification (approve / request change) is P0 | Donor reports must be built from approved data only |
| 2026-11-30 | Report snapshot stores resolved data JSON plus PDF, not just IDs | Later edits to names or descriptions must not change old reports |
| 2026-11-30 | Separate Grant entity with `project_funding` join | Supports many donors per project and one grant across projects |
| 2026-11-30 | Optional `site` on activities and submissions | Supports per-school or per-centre tracking |
| 2026-11-30 | Budget in P1: sanctioned, received, spent plus documents; no accounting | Donors ask about utilization; accounting is out of scope |
| 2026-11-30 | Status computed at read time; one small worker only for reminder emails and large reports | Avoids infrastructure we do not need yet |
| 2026-11-30 | No AI features in the MVP | Does not solve the core problem; rules-based alerts are explainable |
| 2026-11-30 | Aggregate beneficiary data only; consented photos only | Privacy for children and patients |
| 2026-11-30 | Expand/contract migrations | Rolling back an image must not break the database |
| 2026-12-05 | Build and run everything locally first; deploy later to Azure Container Apps instead of a VM | Same Docker image; avoids infrastructure work until there's an app to deploy. Caddy dropped. |
| 2026-12-05 | App-level Blob container and CORS creation is local-only (`AZURE_STORAGE_BOOTSTRAP_LOCAL=true`) | Works with Azurite locally without granting account-level storage permissions in production; Bicep creates container and CORS in issue #5 |
| 2026-12-05 | Supersede demo `uploaded_photo` table with `evidence` (expand-only now; retire `uploaded_photo` in a later contract migration) | Links evidence to submissions and carries `consentForReports`; keeping `uploaded_photo` during transition preserves expand/contract safety |
| 2026-12-05 | Only admin and partnership may create projects, add milestones and KPIs, and change targets; ops is read-only on project setup | These all set donor commitments or the plan they are measured against |
| 2026-12-05 | A project's partner is chosen through a donor grant (`project_funding`) with its sanctioned amount; no `partnerId` on `project` | Follows the separate-Grant decision and avoids two sources of truth |
| 2026-12-05 | Outsiders opening a project get "not found", the same as a missing project | Does not reveal which projects exist |
| 2026-12-05 | Milestone "due soon" means due within 14 days, today included; "today" uses `APP_TIME_ZONE` (default Asia/Kolkata) | Date-only deadlines should change at local midnight |
| 2026-12-05 | Temporarily run CI only on `main` pushes and `workflow_dispatch` (`pull_request` paused) | Conserve private-repo GitHub Actions minutes during rapid hackathon builds; re-enable `pull_request` before code freeze / issue #5 |
| 2026-12-05 | Backend is a separate Node.js + Express service (`apps/api`); Next.js (`apps/web`) is frontend only; npm workspaces with `packages/shared`. Replaces the single Next.js monolith of 2026-11-30 | The organizers' stack is Next.js + Node.js |
| 2026-12-05 | Browser reaches the API only through the web app's `/api/*` rewrite; CORS off; `API_URL` is fixed at web build time | Cookies stay same-origin with no cross-origin setup |
| 2026-12-05 | One API error shape; protected routes check session, then access, then input; data-changing routes require JSON | Predictable clients; JSON-only blocks cross-site form posts now that server actions are gone |
| 2026-12-05 | The API overwrites `X-Forwarded-For` with the address it trusts; auth rate limit counts failed attempts only | The Next.js rewrite passes a caller's header through unchanged |
| 2026-12-05 | Admin and ops members submit and correct progress; every project member can read it | Ops report from the field; partnership reviews rather than enters |
| 2026-12-05 | Latest approved value of a cumulative KPI is per site, by period end then submission time; a submission stops counting once a correction of it is approved | One clear baseline; an unreviewed correction must not erase verified data |
| 2026-12-05 | The explanation for a lower cumulative value is appended to `submission.notes` (and recorded in `audit_log`); a dedicated column is a possible later expand-only migration | No schema change in this slice; notes are append-only |
| 2026-12-05 | Blank KPI boxes mean "not reported"; a submission needs at least one value or activity status. Projects with sites report per site | Forcing zeros would corrupt cumulative figures |
| 2026-12-05 | Evidence photos reuse the SAS upload, are verified on submit and stored only in `evidence`; a correction does not copy the old photos | `evidence.blobKey` is unique, and old submissions must stay as they were |
| 2026-12-05 | Admin and partnership members review; a corrected (superseded) submission can no longer be reviewed; the queue holds unreviewed, uncorrected submissions | Reviews must apply to the version that counts |
| 2026-12-05 | Any project member may comment on, and resolve, comments and blockers; resolving sets resolver and time only | Field and partnership staff both raise and clear blockers |
| 2026-12-05 | Project health rules live in one pure function (`apps/api/src/modules/dashboard/health.ts`); a milestone is "done" when it has activities and all their latest approved states are Completed; a project with no submission is stale 14 days after its start date; `planned_value` is the expected achieved-to-date | Milestones have no completion column; one tested place for the rules |
| 2026-12-05 | Achieved: cumulative = sum over sites of each site's latest approved value; incremental = sum of approved values; percentages are per KPI only | Sites report separately; KPIs with different units are never combined |
| 2026-12-05 | The KPI chart shows achieved as a percentage of each KPI's own target, with a table of the raw numbers | KPIs have different units, so raw values cannot share an axis |
| 2026-12-05 | The dashboard no longer shows the #4 storage-check upload card; photos are uploaded as submission evidence | The dashboard is for project status |
| 2026-12-05 | Reports: "to date" uses approved submissions whose period ends by the report end; "this period", notes and photos use approved submissions that lie inside the period | A report must be reproducible from its period alone |
| 2026-12-05 | Report tables are built once in `packages/shared/src/report-tables.ts` and drawn by the screen, the PDF and the Excel file; the PDF is stored in Blob, the Excel file is rebuilt from the snapshot JSON on download | The numbers can never differ between formats |
| 2026-12-05 | Admin and partnership members preview and generate reports; every project member can read and download them | Reports go to donors; ops can still see what was sent |
| 2026-12-05 | WebP evidence is listed but not drawn in PDFs (React PDF supports JPEG and PNG only) | Library limit |
| 2026-12-05 | Partners and grants are organisation-wide and managed by admin and partnership staff; linking a grant to a project also needs project membership; names of projects the user is not a member of are hidden | Grants span projects; project data stays member-only |
| 2026-12-05 | Allocations across projects can never exceed a grant: checked with the grant row locked, on linking, on changing a grant amount and on creating a project | Two people allocating at once cannot overspend a grant |
| 2026-12-05 | Edits use `PUT`; `project_funding` amounts can be changed (it is not an append-only table) and every change is audited; unlinking is not offered | Removing a link would change past reports' context |
| 2026-12-05 | Expense category is stored as a `[Category] ` prefix in `expense_entry.description` (fixed list); a receipt is corrected by a reversal row (negative amount, reference `Reversal of receipt <id>`, same date as the original) plus a new row; both formats live in `apps/api/src/modules/money/encoding.ts` | No schema change allowed; an expand-only migration can add real columns later |
| 2026-12-05 | Spending has no grant, so balance (received minus spent) is per project; per grant we show allocated, received and not yet received. One currency per project (the first linked grant's) | Matches the existing tables |
| 2026-12-05 | Admin and partnership record receipts; admin and ops record spending; every member can see both. An expense correction of 0 cancels it | Donor money vs field spending |
| 2026-12-05 | Reports (template version 2) include funds and spending up to the period end and spending by category for the period | Same resolved data feeds screen, PDF and Excel |
| 2026-12-05 | Reminders run in `apps/api/src/worker.ts` (node-cron, separate process and Compose service `worker`); each daily digest is one `audit_log` row (`reminder_digest`, `<userId>:<date>`), checked under an advisory lock so the job is idempotent per day; members get their projects, admins all; `sendDigest` is deliberately unimplemented | No notification table and no email provider yet |
| 2026-12-05 | Reminders cover ACTIVE projects only (not draft, on hold or completed) | Avoids noise for projects nobody is running |
| 2026-12-05 | Pages that a role or membership does not allow go to `/forbidden` (403, explains the role rules); unknown pages show 404 | Plain explanation instead of a dead end |
| 2026-12-05 | Playwright tests live in `e2e/` and run against a seeded running stack; `.github/workflows/e2e.yml` starts Docker Compose, seeds and uploads the report, on `main` and by hand (PR runs stay paused like `ci.yml`) | Same stack as production containers |
| 2026-12-06 | UI uses one design system in `apps/web/src/components/ui` (indigo brand, slate text, status = Badge with icon and word); pages compose PageHeader + Card + Table/StatCard/EmptyState, forms go in a side panel (`SplitLayout`) on wide screens | Consistent enterprise look; colour is never the only signal |
| 2026-12-06 | Demo seed gives the two extra demo projects their own grant (Community Programmes Grant FY26) instead of over-allocating the digital grant | Seed data must respect the allocation cap the API enforces |
| 2026-12-06 | The organisation is spelled "Nirmaan" in all visible text; logins `@nirman.org`, package `@nirman/shared` and `NIR-` codes stay as they are | Correct name without breaking data or tests |
| 2026-12-06 | Brand colour is Nirmaan blue: the Tailwind `indigo-*` scale is remapped to blue in `globals.css`, so components keep using `indigo-*` classes | One switch for the whole palette |
| 2026-12-06 | Dashboard impact counters add up approved OUTCOME KPIs per unit across projects, never mixing units | Honest headline numbers, approved data only |
| 2026-12-06 | CSR partner report is a printable web page (`/partners/[id]/report`) built from existing endpoints; no stored snapshot (the per-project donor report stays the official snapshot) | No API or schema change |
| 2026-12-06 | `reviews/loading.tsx` removed: the review queue keeps the list on screen while the next item loads | Split view should not flash a skeleton |
| 2026-12-06 | After a save, forms retry the refresh once and reload the page if the new data never appears (PR #32), a stopgap for the same-page navigation regression, which stays open | Saves must always show their result in the demo |
| 2026-12-06 | Signed-in routes share an `(authenticated)` layout that owns `AppShell`; page content width follows the current URL | Keep the sidebar mounted during navigation without changing each page's content width |
| 2026-12-06 | Review decisions are never pre-selected; the reviewer must choose Approve or Request changes | An approval must be a deliberate act |
| 2026-12-06 | Dashboard order: your next step, portfolio health, projects and needs attention, then impact counters (each linked to its projects) | Action first; impact backed by its source |
| 2026-12-09 | Two outside roles: `field` (field coordinator, one `project_member` row with role FIELD and a site) and `donor` (funder contact via `partner_contact`, never a project member). `ROLES` stays the three staff roles, so every existing check keeps them out | Additive; no existing route changes behaviour |
| 2026-12-09 | Issuing a report to the funder is an append-only `report_issue` row, not a column on `report_snapshot` (which forbids UPDATE). Issuing twice returns the existing row; an issue cannot be withdrawn | Keeps snapshots immutable |
| 2026-12-09 | Donors see live verified data (approved, not superseded) on the portal, and only issued snapshots under Reports | "Where has our money got to" without anyone assembling a spreadsheet; reports stay deliberate |
| 2026-12-09 | Donor access is derived in one resolver (`donorAccess` / `donorProjectIds` in `apps/api/src/lib/permissions.ts`): partner_contact (not revoked) -> partner -> grant -> project_funding -> project. Failures are 403, never 404 | One join, no existence leaks |
| 2026-12-09 | One route boundary before all `/api` routes (after Better Auth, so sign-out works): donors cannot write; field users reach only `/api/me`, `/api/field/*`, `/api/storage/upload-url`; donors only `/api/me`, `/api/donor/*` | A missed check further down cannot leak or write |
| 2026-12-09 | Donor downloads are re-drawn from the frozen snapshot JSON: only their own partner's funding rows, no staff names, and no money at all unless `canSeeFinancials` | The stored PDF holds staff names and money |
| 2026-12-09 | Spending reported inside a field update counts once that update is verified and not superseded; staff-recorded spending counts as before | Field figures are unchecked until reviewed; corrections carry their own lines |
| 2026-12-09 | The existing unique on `project_member(projectId, userId)` stays; the new partial unique indexes are added alongside it. A coordinator has one site per project for now | Dropping it is a contract step for a later release |
| 2026-12-09 | Field coordinators report on activities at their site or owned by them, and on every KPI of the project (no KPI-to-site link exists); "Not done" is stored as NOT_STARTED. Lead indicator for donors = first OUTCOME KPI, else OUTPUT, else first | Spec terms with no schema behind them |
| 2026-12-09 | Field and donor logins are created by the seed or by admins through `POST /api/people`; they cannot be added as staff project members | No invitation emails in this slice |

