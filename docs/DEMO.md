# Five-minute demo

## Before you start (once)

```bash
cp .env.example .env   # set AZURE_STORAGE_CONNECTION_STRING as in README.md
npm install
docker compose up -d db azurite
npm run db:generate && npm run db:migrate:deploy
npm run db:seed && npm run db:seed:demo
npm run dev
```

Open http://localhost:3000. The demo data includes five months of approved history on
NIR-2026-01, money received and spent on every project, and one update waiting for review.
All passwords are `NirmanDemo123!`. Use a private window for the
second person so you can stay signed in as both.

## 1. The dashboard (admin, 45 seconds)

Sign in as `admin@nirman.org`.
- **Your work** at the top lists what this person should do next, most urgent first. It is
  different per role: partnership sees the update waiting for review on NIR-2026-04, ops sees
  projects that need an update.
- Press **Ctrl+K** (or `/`) and type "health" to jump to a project; `G` then `P` opens Projects.
- Summary cards: 3 projects, milestones due soon, overdue milestones, projects with no update in 14+ days.
- **Needs attention**: NIR-2026-01 is *Overdue* (two milestones past their date) and also behind
  plan on students; NIR-2026-05 is *Stale* (no update for 30 days). Each status has an icon and a
  word, not just a colour, and the reasons are written out.
- KPI progress counts **approved** updates only, each KPI against its own target. Cumulative KPIs
  use the latest value; incremental ones add up.

## 2. Ops sends a progress update (ops, 1 minute)

Sign in as `ops@nirman.org` (phone width works too). Open **NIR-2026-01** > **Progress**.
- Pick this month as the period. Enter **150** for *Students enrolled, Hadapsar school*: a warning
  says it is lower than the last approved value (180) and asks why. Explain, or enter 190.
- Set *Run teacher training sessions* to *In progress*, add a photo, leave consent unticked.
- **Submit progress**. The update can never be edited; **Correct this submission** sends a new one.
- Ops cannot open NIR-2026-05 (not a member): the 403 page explains the role rules.

## 3. Partnership reviews it (partnership, 1 minute)

Sign in as `partnership@nirman.org` > **Review queue** (oldest first) > open the update.
- Choose **Request changes** without a comment: it is refused. Add a comment and save.
- As ops, the submission now shows the request; **Correct this submission**, then as partnership
  **Approve** the correction. The history keeps every decision.
- On **Milestones**, add a comment marked as a blocker, then resolve it.

## 4. The dashboard moves (30 seconds)

Back on **Dashboard**: the students figure for NIR-2026-01 now includes the approved value.

## 5. Donor report (partnership, 1 minute)

NIR-2026-01 > **Reports**. Choose this month > **Preview** (nothing is saved) > **Generate report**.
- The report has project and partner, grant and funding, funds and spending, milestones, KPIs
  with the aggregation rule named, field notes and only photos with consent.
- Download the **PDF** and **Excel**: the numbers match because both come from the same frozen
  snapshot. Generate again: version 2 appears; version 1 stays downloadable.

## 6. Money and partners (45 seconds)

- NIR-2026-01 > **Funds**: as partnership record a receipt, then **Correct** it (a reversal row
  appears, the original stays). As ops record an expense and correct it.
- **Partners** > Sahyog Foundation > the grant: try to allocate more than is left: refused.

## 7. Reminders (15 seconds)

```bash
npm run worker:once   # prints each person's digest of overdue and stale projects
npm run worker:once   # second run the same day: nothing new is written
```
