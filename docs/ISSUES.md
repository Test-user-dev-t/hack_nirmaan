# First issues (create these in GitHub, one issue each)

Each slice must satisfy the Definition of Done in AGENTS.md. Schema-dependent slices wait until the domain schema is frozen after discovery.

## Skeleton (can start now, no domain knowledge needed)

**#1 App skeleton + login**
Next.js (App Router, TypeScript, Tailwind, shadcn/ui), Prisma connected to Postgres, Better Auth email+password login, roles `admin | partnership | ops`, seeded demo users.
Accept: log in as each seeded role; role shown in the header; protected route redirects when logged out.

**#2 Docker Compose for the full app**
Add `app` service (Dockerfile, multi-stage), keep `db` and `azurite`.
Accept: on a clean laptop, `docker compose up --build` serves the app on :3000 with migrations applied.

**#3 CI pipeline**
GitHub Actions: install, lint, type-check, test, build image on every PR.
Accept: a failing test turns the PR red; green PR shows the built image.

**#4 Blob upload round-trip**
Server issues a short-lived SAS URL; browser uploads directly; a second endpoint issues a read SAS for authorized users only. Works against Azurite.
Accept: upload a photo, reload, see it; a logged-out request is rejected.

**#5 Deploy to Azure Container Apps** (after #1-#4 are merged). Bicep for the Container Apps environment, app and storage; image pushed from GitHub Actions; `prisma migrate deploy` as a pipeline step; `/api/health` used as the health probe.
Accept: merging a PR updates the live site; the health endpoint returns 200; rolling back to the previous revision works.

## P0 slices (start after schema freeze)

**#6 Project setup**: partner, grant, project, commitments (versioned), milestones, activities, KPIs; `project_members` assignment.
**#7 Progress submission**: ops submits KPI values with notes, optional site, and photos; append-only; mobile-first form.
**#8 Review**: partnership approves or requests change; decision history; only approved data counts.
**#9 Comments and blockers** on project, milestone and activity.
**#10 Dashboards**: partnership and ops views with computed status (actual vs planned, stale, overdue).
**#11 Donor report**: select project and period, generate PDF from approved data, store snapshot.

## P1 slices

**#12 Excel import** (fixed template, validation, error preview, duplicate detection)
**#13 Budget tracking** (sanctioned, received, spent, documents)
**#14 Commitment change history** with ops acknowledgement
**#15 Report versions** (v1 superseded by v2) and audit view
**#16 Reminders** (worker container, email) and reporting calendar
**#17 Program templates** (skilling, digital classrooms, health camps)
