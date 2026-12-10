# Nirmaan ImpactHub — UI Architecture & Step-by-Step Build Plan

> Grounded in **Nirmaan (`nirmaan.org`)** CSR operations (Schedule VII Education, Skilling & Placement, Health & Community; Domestic + FCRA grants; district/school field capture) and mapped directly to `docs/openapi/openapi.yaml`.

---

## 1. Visual & Interaction System (Already Built in Step 2)

- **Palette (`globals.css`):** Warm alabaster canvas (`#F7F6F2`), crisp elevated white surfaces (`#FFFFFF`), `1px solid #E4E2DA` hairlines, WCAG AA slate ink (`#141C24` / `#526075`), and **Nirmaan Civic Blue (`#1D4ED8` / `#1E40AF`)** matching `nirmaan.org` and `docs/DECISIONS.md` #60, with full `[data-theme="dark"]` slate-navy parity and `[data-text-size="lg"]` support.
- **Typography (`layout.tsx`):** `Inter` + `JetBrains Mono` with `tabular-nums`, Indian Rupee lakh/crore grouping (`formatInr`, e.g. `₹50,00,000`), and consistent dates (`9 Dec 2026`).
- **Battle-Tested Primitives (`apps/web/src/components/ui/`):**
  - Radix UI Dialog-backed `Drawer` (`drawer.tsx`) & `Dialog` (`dialog.tsx`) for focus traps, Esc dismissal, and focus restoration.
  - Radix UI `Popover` (`popover.tsx`) & keyboard-accessible `Tooltip` (`tooltip.tsx`).
  - `Skeleton` (`skeleton.tsx`), `ViewSwitcher` (`view-switcher.tsx`), `Table` with `compact | comfortable` density (`table.tsx`).
  - Domain charts: **4-Number KPI Bullet Bar** (`kpi-bullet-bar.tsx`: verified actual vs pending submitted overlay vs planned tick vs target) & **Dual-Denominator Financial Bar** (`money-bar.tsx`: `% of received` + `% of sanctioned`).

---

## 2. Step-by-Step Screen & API Build Order

### Step 3 — Shell, Auth, Role Routing & Real Notifications
- **Auth & Role Routing (`/`, `/login`, `/forbidden`):**
  - Fix `/` and `LoginForm` redirect using `homePathFor(user.role)` so `field` -> `/field`, `donor` -> `/portal`, and staff (`admin`, `partnership`, `ops`) -> `/dashboard`.
  - Keep existing Playwright selectors (`Email address`, `Password`, `Sign in`, `role="alert"`, `"You do not have access to this page"`).
  - Add show/hide password toggle and `"From commitments to measurable impact"` framing.
- **Persistent Shell & Navigation (`components/layout/*`):**
  - Role-filtered desktop collapsible sidebar + mobile menu (`nav[aria-label="Main"]` retaining `Dashboard`, `Projects`, `Review queue`, `Partners`, plus role-gated `Operations`, `Programmes`, `Administration` for `admin`, and clean outside shells for `/field` and `/portal`).
  - Live **Notification Bell Drawer** connected to `GET /api/notifications/unread-count`, `GET /api/notifications`, `POST /api/notifications/:id/read`, `POST /api/notifications/read-all`, `GET/PUT /api/notifications/preferences`, and Web Push subscribe/unsubscribe (`GET /api/notifications/push/public-key`, `POST /push/subscribe`, `POST /push/unsubscribe`).
  - Upgraded `⌘K` Command Palette covering pages, projects, partners, and role-safe quick actions.

### Step 4 — Role-Tailored Command Centers (`/dashboard`, `/ops`, `/field`, `/portal`)
- **`/dashboard` (`admin`, `partnership`, `ops`):**
  - Single interactive **Portfolio Health Bar** (clickable status segments), **Action Counters** (pending reviews, first-checks / escalated `>=3d`, expense checks waiting), **Priority Action Inbox** (`YourWork`), and honest approved-only **4-Number KPI Bullet Bars** (retaining `<li>` text `"Students enrolled ... of 500 students"` for Playwright `demo-path.spec.ts`).
- **`/ops` (`admin`, `partnership`, `ops`):**
  - Operations triage hub backed by `GET /api/ops/overview` and `GET /api/checks/queue` + `POST /api/submissions/:id/checks` (with 3-day escalation indicator for `partnership` fallback).
- **`/field` (`role === "field"` — Mobile-First 360–390px):**
  - Dedicated thumb-friendly shell + bottom nav (`Today`, `Updates`, `Blockers`, `Inbox`).
  - Connected to `GET /api/field/today`, `GET/POST /api/field/submissions`, `POST /api/field/submissions/:submissionId/correct`, `GET/POST /api/field/blockers`, `POST /api/storage/upload-url` with idempotent `clientId`, per-file upload retry, local draft recovery banner, and explicit report-consent switches.
- **`/portal` (`role === "donor"` — Editorial CSR Funder Portal):**
  - Clean partner report view backed by `GET /api/donor/overview`, `GET /api/donor/projects/:projectId`, `GET /api/donor/reports`, `GET /api/donor/reports/:snapshotId/download`, `GET /api/donor/reports/:snapshotId/thread`, `POST /api/donor/reports/:snapshotId/acknowledge`, `POST /api/donor/reports/:snapshotId/messages`.
  - Enforces financial redaction (`canSeeFinancials === false`) and shows only verified achievements and consented photographs.

### Step 5 — Projects Portfolio, Creation & Central 7-Tab Workspace
- **`/projects` & `/projects/new`:**
  - `ViewSwitcher` (Table with compact/comfortable density <-> Card grid), server `q` search, health filter popover, cursor pagination (`page.nextCursor`), and `GET /api/projects/options` Program Template selector on creation (`programTemplateId` + template KPI targets).
- **`/projects/[id]` (preserving all 7 `?tab=` routes):**
  - `overview`: Situation metrics, **4-Number KPI Bullet Bars**, Recharts Trend Line + accessible data table toggle, blockers, upcoming milestone.
  - `milestones`: Switchable Milestone List / Timeline + **Sites & Activities Delivery Board** backed by `/api/projects/:id/sites` & `/api/projects/:id/activities` (create, edit, archive, restore).
  - `kpis`: Target version history (`v1`, `v2`...) + `changeKpiTarget` (locked to `admin` once verified progress counts).
  - `progress` & `/submissions/[submissionId]`: Guided submission form (keeping `demo-path.spec.ts` labels), cursor-paged updates list, and submission detail with Approved-vs-Submitted Diff, first-check log, maker-checker guard, consent-badged evidence, blockers/comments, and report lineage.
  - `funds`: Dual-Denominator Money Bar, grant `allowedCategories` indicators, receipts (+ reversals), expenses (+ corrections), and inline **Expense Bill Checks** (`POST /api/projects/:id/money/expenses/:expenseId/checks`).
  - `reports`: **Report Dues / Obligations** (`GET/POST/cancel /api/projects/:id/reports/dues`), **Report Studio Split Preview** (`Period start`, `Period end`, `Preview`, `Generate report`), **Issue to Funder** (`POST /api/reports/:snapshotId/issue`), PDF/Excel downloads, and **Funder Q&A Threads & Staff Replies**.
  - `team`: Full **Project Member Governance** (`GET/POST/DELETE /api/projects/:id/members`) enforcing org-to-project role compatibility and last-manager guards.

### Step 6 — Verification Center, Partners/Grants, Programmes & Admin Consoles
- **`/reviews` (`admin`, `partnership`, `ops` tabs):**
  - Unified Verification Split View keeping `demo-path.spec.ts` selectors intact:
    1. **Final Reviews** (`/api/reviews/queue` + diff vs approved + maker-checker check)
    2. **Field First-Checks** (`/api/checks/queue` for `ops` & escalated `>=3d` for `partnership`)
    3. **Expense Bill Checks** (`/api/expense-checks/queue`)
- **`/partners`, `/partners/[partnerId]`, `/grants/[grantId]`:**
  - **Funder Portfolio Strip** (`GET /api/partners/portfolio`: Domestic vs FCRA totals, overdue instalments, next due report) + searched/paged partners table/cards.
  - Grant page adds `fundOrigin`, `restriction`, `onBehalfOf`, `unitsFunded`, `allowedCategories`, and **Expected Instalments** (`GET/POST/cancel /api/grants/:grantId/instalments`).
- **`/programs` (`admin`, `partnership`):**
  - Programme Templates CRUD/Archive/Restore (`/api/programs`) + live **Programme Roll-up** (`/api/programs/:id/rollup`).
- **`/admin` (`admin` only):**
  - 3 tabs: **People & Access** (`/api/people`: create all 5 roles, change staff role, soft-disable with reason modal, enable, revoke contact), **Catalog Masters** (`/api/catalog`: expense categories & report kinds), and **Immutable Audit Log** (`/api/audit` with filter popover & JSON Before/After Drawer).

### Step 7 — Verification & PR
- Update `PROGRESS.md` & `docs/DECISIONS.md` (if new frontend decisions are made).
- Run `npm run typecheck`, `npm run lint`, `npm test -w @nirman/web`, and `npm run build -w apps/web`.
- Open a PR on `feat/ui-impacthub` into `main`.

## Patterns

- Use one `PageHeader` with a plain title, linked parent breadcrumbs where relevant, and a current crumb. Put the single main page action in `primaryAction` and related actions in `actions`. On phones actions follow the heading.
- Start with the records that need a decision and link to the relevant record or open its drawer. Use `CardHeader`, `CardTitle` and `CardContent` for sections. Use 16 px between related items and 24 px between sections.
- Use named skeletons and an announced loading message while data is pending. An `EmptyState` explains what happened and offers a next step when one exists. For errors, use `Alert` with a retry or a recovery link. Route refused access to `/forbidden`.
- Use `Table` with a caption and scoped headers for comparison on wider screens. Pass a semantic list of the same records as `mobileCards` to give each record a readable title, status and action below 768 px. Use text with status colours, visible focus rings, and labelled inputs. Check keyboard access and axe A/AA at 390 px.
- Keep phone shortcuts and grouped desktop links on the same role-filtered navigation model. Use server totals for waiting badges and keep the current location exposed with `aria-current`.
