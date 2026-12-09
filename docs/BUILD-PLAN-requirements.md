# Requirements build plan: gaps, blockers and Codex prompts

> **This run (req2) is based on `main` @ `906cdad`, not `claude/final`.** `main` has no `ChangeRequest` model, no tasks/requests/calendar modules and a different UI theme, so every lane must re-check its gaps against `main`. Lanes branch from `claude/req2-base` and push to `claude/req2-<lane>`. Nothing is merged into `main`.

Original base: branch `claude/final` (`8e41921`) of hack_nirmaan. Requirements: `docs/REQUIREMENTS-nirmaan-meeting.md`.
Checked against the real code: `apps/api/prisma/schema.prisma`, `apps/api/src/modules/*` and `packages/shared/src/permissions.ts`.

## A. Gaps between the existing API and the new requirements

| # | Requirement | What exists today (code evidence) | Gap | Size |
|---|---|---|---|---|
| G1 | Pre-project pipeline: requirement → feasibility → negotiation → proposal → donor approval (FR-4…FR-10) | `ProjectStatus` = DRAFT, ACTIVE, ON_HOLD, COMPLETED. A project needs `code`, `startDate` and `endDate` at creation. No requirement, feasibility or proposal models or routes | New `Opportunity` entity (donor requirement), `FeasibilityRound` (Partnerships ask → Ops response, versioned), `Proposal` (+ versions, export, sent-on), and `DonorDecision`. Converting an approved opportunity creates the `Project` | **L** |
| G2 | Negotiation versions of target, budget and timeline (FR-7) | `CommitmentVersion` versions only a single KPI target | Version the whole plan (targets + budget + timeline) per round | M |
| G3 | Proposal document export (FR-8, FR-9) | `reports` builds PDF snapshots for *progress* reports only | Proposal template: need assessment, objectives, milestones, line items, budget and cash flow, timeline, cadence. Reuse the report PDF pipeline. Add a DOCX export | M |
| G4 | **The donor is the final approver of change requests** (FR-18…FR-20) | `requests/routes.ts:16` `POST /:id/decision` → `requireRoles(ADMIN_ROLES)`, and `decideChangeRequest` asserts ADMIN | Re-route: Ops raises → Partnerships forwards → Partnerships records the **donor's** decision with evidence. Statuses PENDING, FORWARDED_TO_DONOR, APPROVED, REJECTED, WITHDRAWN. On approval, apply it (budget ↑ on line item / due date moves). Link the request to a line item (`activityId`) and add an attachment. Remove Admin from the chain | M |
| G5 | Line items with dates **and** budget, plus overrun detection (FR-11…FR-15) | `Activity` has only `dueDate` (no start date, no budget). `ExpenseEntry` links to `milestoneId` but not `activityId`. There is no planned vs actual | Add `Activity.startDate` and `Activity.budgetAmount`, plus `ExpenseEntry.activityId`. Planned vs actual per line item and milestone. Warn at 80% and alert at 100% of budget. Show a timeline/Gantt | M |
| G6 | **Single source of truth: communication log** (FR-24…FR-28), the core problem | `Comment` (per project, `isBlocker`) and `ReportMessage` (per report only). No channel type, participants or occurrence time, and no read/acknowledge tracking | New `Interaction` (type CALL, WHATSAPP, EMAIL, MEETING, NOTE; occurredAt; participants; summary; attachments; linked line item or change request) plus `InteractionAck` (who must acknowledge, and when they did). Notifications plus an "unacknowledged" list | **L** |
| G7 | Escalation to Admin (FR-26, FR-32) | None. (`CHECK_ESCALATION_DAYS` is an unrelated auto-reassignment of checks) | `Escalation` model (raisedBy, against-team, linked record, status OPEN/RESOLVED, resolution note), an admin inbox, and notifications | M |
| G8 | Admin = platform + read-all + escalations only (FR-29…FR-31) | `permissions.ts`: admin is also in MANAGER, SUBMITTER, REVIEWER, REPORT, RECEIPT, CHECKER, EXPENSE_CHECK and EXPENSE roles, so it can do day-to-day work. `ORG_WIDE_ROLES` = admin (read-all ✅) | Remove admin from the operational *write* role lists. Keep read-all, user management and escalations | S (but touches many tests) |
| G9 | Admin "creates new roles" for teams | Roles are a fixed enum (`ALL_ROLES`). `people` can only switch between fixed roles | Either full custom RBAC (big) or **teams/sub-teams + job titles inside the fixed roles** (small). Needs a decision | S–L |
| G10 | Oversight flags for possible fund misuse (FR-31) | `dashboard/summary` has counts, with no anomaly rules | Flags: line-item overrun, spend without evidence, many change requests on one project, overdue reports, expenses queried. Shown in an admin view | M |
| G11 | Reporting cadence monthly, quarterly **or yearly**, auto-scheduled (FR-21…FR-23) | `ReportingFrequency` = MONTHLY, QUARTERLY. `ReportDue` rows are created by hand (`POST /reports/dues`) | Add YEARLY. Store a cadence per grant/project and auto-generate `ReportDue` rows. Remind 7 and 2 days before, and alert when overdue | S |
| G12 | **Operations drafts the report**, Partnerships finalises and sends it (FR-22) | `REPORT_ROLES` = admin, partnership. Ops cannot draft | Draft → submitted to Partnerships → finalised → "sent to donor on" date. Ops gets draft rights | S |
| G13 | Donors are added by Partnerships | `partners` `POST /` exists for the manager roles (admin + partnership) | ✅ Works. Only remove admin once G8 lands | – |
| G14 | Review queue: Ops completes → Partnerships reviews (FR-16, FR-17) | `reviews` has an Ops check, then a Partnerships review of *field submissions* | ✅ Mostly works. If the field role is dropped, Ops submits directly. "Approve" vs "accept" wording to be confirmed | S |
| G15 | Excel tracker import (FR-34) | `projects/:id/import/*` imports **into one existing project** | Also import line items (title, owner, start, end, budget, status) | S–M |
| G16 | Donor portal / field role | Both exist (`/api/donor/*`, `/api/field/*`) | Not mentioned in the meeting. Keep them behind flags until Nirmaan answers | – |

## B. Blockers and risks

| # | Blocker | Impact | Resolution |
|---|---|---|---|
| B1 | **Open product questions**: does the donor log in, is there a field role, does Partnerships approve or acknowledge, custom roles or teams | G9, G14 and G16 can't be finished correctly | Ask Nirmaan the 7 questions in the requirements doc. Meanwhile build behind flags with the defaults in section C |
| B2 | **Parallel lanes editing `schema.prisma` and migrations conflict** | Merge failures, broken migrations | Lane R0 owns *all* schema and shared contracts and goes first. Feature lanes don't add migrations |
| B3 | **Cloud sessions can't push** (GitHub 403, no Claude GitHub App on Test-user-dev-t/hack_nirmaan) | Delivery goes through the Drive bundle workaround (it works, but slowly) | Have the repo owner install the Claude GitHub App. Until then, keep the Drive-bundle delivery |
| B4 | **Narrowing admin rights (G8) breaks existing tests, seeds and e2e** that use admin as a do-everything user | A red CI on the lane | The same lane updates the tests and seed. Use partnership/ops demo users in specs |
| B5 | **Project invariants** (code, dates and funding required; status DRAFT) don't fit the pre-approval stages | Hacking `Project` would break existing screens | A separate `Opportunity` entity, converted to a `Project` on donor approval |
| B6 | No proposal template from Nirmaan | The export may not match their format | Build a generic template. Swap it once they share a sample |
| B7 | Email capture (FR-28) needs inbound mail infrastructure | Out of scope for the hackathon | Manual "log interaction" plus attachments now. A forward-to address later |
| B8 | **`main` keeps moving** (teammates' PRs #44–#52) | `claude/final` drifts | Rebase or merge `origin/main` at the start of each lane |
| B9 | **Codex capacity**: dp is out of credits, and others are partly used | Lanes may stop mid-run | 6 lanes max. Spare accounts: decb, pm, mz |
| B10 | No Docker on the Windows laptop | Local test runs use embedded Postgres from scratch | Already worked around (`pgrun`). Cloud lanes test against their own Postgres |

## C. Defaults until Nirmaan answers (build behind flags)
- The donor does **not** log in by default (`FEATURE_DONOR_PORTAL=false`). Partnerships records donor decisions with an evidence attachment.
- The field role is kept (`FEATURE_FIELD_APP=true`), and Ops can also submit directly.
- Partnerships **accepts** completed work for reporting. The UI wording is "Accept for donor report".
- "New roles" = **teams and job titles** inside the fixed roles (no custom RBAC).

## D. Lane plan (cloud, Codex, base `claude/final`)

| Order | Lane | Account | Scope | Depends on |
|---|---|---|---|---|
| 1 | **R0 schema + contracts** | pravardhan | One migration and all shared Zod contracts for G1, G2, G4, G5, G6, G7, G10, G11, G12. Seed updates | – |
| 2 | R1 pipeline API | pmb | G1, G2, G3: opportunities, feasibility rounds, proposals (+PDF/DOCX), donor decision, convert to project | R0 |
| 2 | R2 money and changes API | mpb | G4, G5, G10: change-request re-route and apply, line-item budget, planned vs actual, overrun and oversight flags | R0 |
| 2 | R3 communication API | mzb | G6, G7: interactions, acknowledgements, escalations, notifications | R0 |
| 2 | R4 roles and reporting API | aruna | G8, G9 (teams), G11, G12, G15 + test/seed fixes | R0 |
| 3 | R5 UI | mp | Screens for all of the above in the stitch design (`claude/final` look) | R1–R4 |
| 4 | R6 integration + e2e | sujith | Merge R1–R5, fix conflicts, Playwright journey for the 12 lifecycle stages | R5 |

## E. Codex card template (one per lane; fill in SCOPE and TASK)

```
Lane <ID>. Repo hack_nirmaan (npm workspaces: apps/web Next.js, apps/api Express + Prisma + Better Auth,
packages/shared Zod). Base branch: claude/final. First: git merge --no-edit origin/main and resolve
conflicts keeping both sides. Read AGENTS.md, docs/DECISIONS.md and docs/REQUIREMENTS-nirmaan-meeting.md
(source of truth for behaviour) and docs/BUILD-PLAN-requirements.md sections A-C.
Rules: Zod-validate every body, query and param. Check permissions in the API on every request (never trust
the client). Records are append-only where the requirements say history matters (versions, decisions,
interactions, escalations, audit). Every write goes to AuditLog. Money is Decimal(14,2) INR. Use only
the schema and contracts from lane R0 (do NOT edit schema.prisma or add migrations unless you are R0).
Every route gets a happy-path test and a permission-denied test.
SCOPE: <files/modules this lane may touch>
TASK: <numbered list from section F>
CHECKS (all must pass): npm ci; npx -w @nirman/api prisma generate; npm run typecheck; npm run lint;
npx vitest run --root apps/web; API tests against Postgres (docker or apt postgresql); npx tsc -p e2e;
npm run build -w @nirman/web.
Finish with: files changed, how to test, REQUESTS (things another lane must do), known gaps.
```

## F. Lane tasks (paste into TASK)

**R0 schema + contracts**
1. Add enums: `OpportunityStatus` (REQUIREMENT, FEASIBILITY, NEGOTIATION, PROPOSAL_SENT, APPROVED, DECLINED, CONVERTED); `InteractionType` (CALL, WHATSAPP, EMAIL, MEETING, NOTE); `EscalationStatus` (OPEN, RESOLVED); `ChangeRequestStatus` (PENDING, FORWARDED_TO_DONOR, APPROVED, REJECTED, WITHDRAWN); add YEARLY to `ReportingFrequency`; `ReportStatus` (DRAFT, SUBMITTED, FINALISED, SENT).
2. Add models:
   - `Opportunity`: partnerId, programTemplateId, title, region, targetSummary, targetValue, unit, periodMonths, status, ownerId (partnership), convertedProjectId?
   - `FeasibilityRound`: opportunityId, round, askedById, askNote, respondedById?, feasibleTarget, resourcesNeeded, budgetEstimate, timelineMonths, response, respondedAt
   - `Proposal` + `ProposalVersion`: needAssessment, objectives, milestones JSON, lineItems JSON, budget, cashflow JSON, timeline, cadence, sentToDonorAt, sentById
   - `DonorDecision`: subject type (PROPOSAL / CHANGE_REQUEST), subjectId, decision, decidedOn, recordedById, evidenceBlobKey, note
   - `Interaction`: projectId?, opportunityId?, activityId?, changeRequestId?, type, occurredAt, participants text[], summary, attachments text[], authorId
   - `InteractionAck`: interactionId, userId, requiredAt, acknowledgedAt?
   - `Escalation`: projectId, raisedById, againstRole, linked record, reason, status, resolvedById?, resolution?, resolvedAt?
   - `Team`: name, role. `User.teamId?` and `User.jobTitle?`
   - `ReportCadence` on DonorGrant/Project: frequency, dayOfPeriod
3. Extend: `Activity.startDate`, `Activity.budgetAmount`; `ExpenseEntry.activityId`; `ChangeRequest.status`, `activityId`, `attachmentBlobKey`, `forwardedAt`, `forwardedById`; `ReportSnapshot.status`, `draftedById`, `sentToDonorAt`.
4. Write one expand-only migration (backfill ChangeRequest.status from existing decisions), shared Zod schemas and DTOs in packages/shared/src (one file per area), a seed with one opportunity at each stage, and contract tests.

**R1 pipeline API** (`apps/api/src/modules/opportunities/**`, `proposals/**`)
1. CRUD for opportunities (partnership owner; ops can read the ones they're asked about; admin read-only).
2. `POST /opportunities/:id/feasibility` (partnership asks); `POST /feasibility/:id/respond` (ops). Status moves automatically.
3. Proposal versions; `GET /proposals/:id/export?format=pdf|docx`; `POST /proposals/:id/sent`.
4. `POST /proposals/:id/donor-decision` (partnership records it with evidence). On APPROVED: `POST /opportunities/:id/convert` creates the Project, funding, milestones and line items from the proposal, and copies the cadence.

**R2 money and changes API** (`modules/requests/**`, `money/**`, `dashboard/**`)
1. Change requests: ops (and partnership) raise; partnership forwards; partnership records the donor decision; **remove the admin decision route**; on approval, apply the budget or date change to the line item; full history.
2. Line-item budget: CRUD for startDate and budgetAmount on activities; expenses may link to an activityId; `GET /projects/:id/budget` returns planned vs actual per line item and milestone.
3. Oversight flags service plus `GET /oversight/flags` (admin, read-only): overrun ≥100% (warning at 80%), spend without evidence, ≥3 change requests in 90 days, overdue report, queried expenses.

**R3 communication API** (`modules/interactions/**`, `escalations/**`)
1. Interactions: create and list per project or opportunity with filters; attachments through the existing storage module; @mention users → InteractionAck rows plus notifications; `POST /interactions/:id/ack`; `GET /me/unacknowledged`.
2. Escalations: any partnership or ops member raises one; admin inbox `GET /escalations`; `POST /escalations/:id/resolve` (admin) with a note; notifications to both teams.

**R4 roles and reporting API** (`packages/shared/src/permissions.ts`, `modules/people/**`, `reports/**`, `imports/**`)
1. Remove admin from MANAGER, SUBMITTER, REVIEWER, REPORT, RECEIPT, CHECKER and EXPENSE lists. Keep ORG_WIDE read and ADMIN user management. Update every affected test and seed.
2. Teams and job titles CRUD (admin); users get a team.
3. Report workflow: ops drafts, partnership finalises and marks sent. Cadence auto-generates ReportDue rows. Reminders at 7 and 2 days, plus overdue alerts.
4. Excel import of line items (title, owner email, start, end, budget, status) with a preview.

**R5 UI** (apps/web only; keep the stitch look from `claude/final`: blue #003C7A, yellow #FFBC00, white)
Screens:
- Partnerships: Pipeline board (opportunity stages); Opportunity detail with feasibility rounds and proposal versions (export / mark sent / record donor decision)
- Ops: Feasibility inbox
- Project → Budget tab (planned vs actual, overrun chips) and a Line items timeline (Gantt)
- Change requests with status timeline
- Project → Conversation tab (log interaction, filter by type, acknowledge)
- "Needs my acknowledgement" widget
- Escalate button, and an Admin escalation inbox plus oversight flags
- Admin teams page
- Report draft → finalise → sent flow

Every screen has loading, empty, error and forbidden states and works at phone width.

**R6 integration + e2e**
1. Merge R1–R5 in order and resolve conflicts.
2. Write a Playwright journey: requirement → feasibility → proposal → donor approval → convert → line items → evidence → accept → change request (donor approves) → report sent → escalation resolved.
3. Add access tests per role.
4. Update docs/DEMO.md.

## G. Dispatcher wrapper (cloud session, one per lane)
Same as the earlier lanes: install Codex; restore `CODEX_AUTH_<ACCT>`; `git checkout -B claude/req-<lane> origin/claude/final`; run Codex with `-s workspace-write -c approval_policy=never -c sandbox_workspace_write.network_access=true`; run the checks; deliver `git bundle create … origin/claude/final..HEAD` to Drive as `REQ-<lane>.bundle` (the GitHub push returns 403). Claude on the laptop pushes each bundle to `claude/req-<lane>`, **never to main**.
