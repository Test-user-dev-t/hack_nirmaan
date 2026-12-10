# Build plan

> **Historical build log**: Slices 1–9 below are complete, and subsequent hardening added schema indexes, notifications delivery, and structured logging. For current backend architecture and schema documentation, see [apps/api/README.md](../apps/api/README.md) and [docs/ERD.md](ERD.md).

Slices are built in order. Each one is a branch and a PR stacked on the previous slice
(`main` <- #8 <- #9 <- ...), so merge them in order. Tick a slice when its PR is open.

## Hard rules (every slice)
- Backend logic and Prisma in `apps/api`; `apps/web` is screens only; shared Zod in `packages/shared`.
- API routes: session, then project access, then role, then Zod. One JSON error shape.
- Append-only tables are never updated or deleted; corrections are new rows.
- Statuses (overdue, stale, behind plan) are computed at read time.
- Only submissions whose latest review is "approved" count towards progress and reports.
- Never average different KPI types into one percentage.
- Accessible: labels, keyboard, visible errors, colour never the only signal, charts have a table.
- `audit_log` row for every create, change, review and report generation.
- No change to `schema.prisma` or existing migrations.

## Decisions taken for this plan (no schema change)
- Expense category: chosen from a fixed list, stored as a `[Category]` prefix in `expense_entry.description`.
- Fund receipt correction: a reversal row (negative amount, reference `Reversal of receipt <id>`) plus a new row.
- Reminder digests: one `audit_log` row per user per day (`entityType = reminder_digest`), which also makes the job idempotent.

## Slices
- [x] 1. Submissions (#8) `feat/8-submissions`
- [x] 2. Review and verification (#9) `feat/9-reviews`
- [x] 3. Dashboard (#10) `feat/10-dashboard`
- [x] 4. Donor reports (#11) `feat/11-reports`
- [x] 5. Partners, grants and funding (P1) `feat/12-partners-grants`
- [x] 6. Funds and expenses (P1) `feat/13-money`
- [x] 7. Reminders worker (P1) `feat/14-reminders`
- [x] 8. End-to-end tests and polish `chore/15-e2e-polish`
- [x] 9. Field coordinator and funder roles, schema and API only (#37) `feat/18-roles`. Web screens and automated tests still to do.

## Slice details
1. **Submissions**: period, KPI values (per site), activity status, note, photos with consent (unchecked);
   one transaction; non-negative; period end not in future; lower cumulative value needs an explanation;
   corrections via `supersedesId`; history with computed state; `POST/GET /api/projects/:id/submissions`, GET one.
2. **Reviews**: partnership and admin approve or request changes (comment required); new row per decision;
   comments on submission, milestone or activity with blocker flag and resolve; review queue oldest first;
   `POST /api/submissions/:id/reviews`, `GET /api/reviews/queue`, comment endpoints.
3. **Dashboard**: counts; project table with computed status (Overdue > Stale > Behind plan > On track);
   KPI achieved vs current target; needs-attention list; one bar chart with a table alternative;
   `prisma/seed-demo-progress.ts` + `npm run db:seed:demo`; `GET /api/dashboard/summary`, `GET /api/dashboard/projects/:id/kpis`.
4. **Reports**: preview, then generate an immutable `report_snapshot` (JSON + PDF in Blob, next versionNo per period);
   PDF (React PDF) and Excel (ExcelJS) from the same resolved data; consented photos only; history with downloads.
5. **Partners and grants**: create/edit partners and grants; link grants to projects with an allocation; no over-allocation.
6. **Funds and expenses**: append-only receipts and expenses with corrections; received, spent and balance per
   project and grant; included in reports. Decimal only.
7. **Reminders worker**: separate `node-cron` process; daily digest of overdue milestones and stale projects per user;
   idempotent per day; sending left unimplemented.
8. **E2E and polish**: Playwright in `e2e/` with its own CI workflow; demo path; empty and loading states;
   403 page; README from a clean clone; `docs/DEMO.md`.
9. **Field and funder roles** (schema and API): `FIELD` project role scoped to one site; `partner_contact` for funder logins;
   append-only `report_issue`; global route boundary (donors read-only, outside roles reach only their own surface);
   `/api/field/*`, `/api/donor/*`, `POST /api/reports/:snapshotId/issue`, admin `/api/people`; demo seed. Expand-only migration.

