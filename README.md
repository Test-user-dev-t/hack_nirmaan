# Nirmaan CSR tracker

Tracks CSR project activity and progress for Nirmaan: projects, milestones and KPIs, field progress
updates with photo evidence, review and approval, a dashboard, donor reports (PDF and Excel),
partners and grants, funds and spending, and daily reminders. Rules for contributors: `AGENTS.md`.

- `apps/web`: Next.js screens (no database code)
- `apps/api`: Express API, Prisma, Better Auth, and the reminders worker (`src/worker.ts`)
- `packages/shared`: validation schemas, types and labels used by both
- `e2e`: Playwright end-to-end tests

## Run locally (from a clean clone)

You need Node.js 22 and Docker.

```bash
cp .env.example .env
```

Set `AZURE_STORAGE_CONNECTION_STRING` in `.env` to the Azurite development string:

```
DefaultEndpointsProtocol=http;AccountName=devstoreaccount1;AccountKey=Eby8vdM02xNOcqFlqUwJPLlmEtlCDXJ1OUzFT50uSRZ6IFsuFq2UVErCz4I6tq/K1SZFPTOtr/KBHBeksoGMGw==;BlobEndpoint=http://127.0.0.1:10000/devstoreaccount1;
```

Then:

```bash
npm install
docker compose up -d db azurite
npm run db:generate
npm run db:migrate:deploy
npm run db:seed        # demo users and project
npm run db:seed:demo   # approved updates, an overdue and a stale project
npm run dev            # web on http://localhost:3000, API on :4000
```

## Install as an app

Open the app over HTTPS or on `localhost`. In supported browsers, choose **Install ImpactHub**
from the signed-in sidebar or mobile toolbar. On iPhone or iPad, use Safari's Share menu and
choose **Add to Home Screen**. The service worker only provides an offline fallback page; it does
not cache signed-in pages, project data, or API responses.

Reminders run as a separate process: `npm run worker` (daily) or `npm run worker:once`.

## Roles and demo logins

The normal seed creates `admin@nirman.org`, `partnership@nirman.org` and `ops@nirman.org`
with password `NirmanDemo123!`. For a separate dataset with all five roles, run the following
after applying the migrations.

```bash
npm run db:seed:5roles -w @nirman/api
```

| Role | Five-role demo login | What they do |
| --- | --- | --- |
| Admin (`admin`) | `demo.admin@nirman.org` | Creates accounts with basic details, deactivates or removes accounts, approves field staff accounts and decides change requests. Removal disables and hides the account. |
| Partnership (`partnership`) | `demo.partnership@nirman.org` | Uses Overview, opens project details from Projects, reviews updates in the Review queue, raises requests, assigns tasks to Operations and filters report deadlines in Calendar. |
| Operations (`ops`) | `demo.ops@nirman.org` | Works on tasks from Partnership, uploads progress for Partnership, assigns tasks to Field, requests field staff accounts when needed and uses Calendar. |
| Field (`field`) | `demo.field@nirman.org` | Works on tasks assigned by Operations and submits site updates from a phone. |
| Donor (`donor`) | `demo.donor@example.org` | Views funding, impact and issued donor reports in the read-only portal. |

The five-role demo uses `NirmanDemo123!` by default. Set `DEMO_PASSWORD` in your local `.env`
to use another password for these five accounts. Follow the [five-minute demo](docs/DEMO.md)
for setup and the walkthrough.
### Trying email locally (Mailpit)

Mailpit catches every email the app sends, so nothing reaches a real inbox.

```bash
docker compose up -d mailpit
# in .env:  SMTP_URL="smtp://localhost:1025"   MAIL_FROM="Nirmaan <no-reply@nirman.local>"
npm run worker:once     # sends what is waiting; read it at http://localhost:8025
```

Email is sent only for the important kinds (changes asked for, spending queried, report issued,
funder question or reply, daily digest), only to people push did not reach, and only for messages
from the last hour. So trigger the event first, then run the worker. Under `docker compose up`
the worker already points at Mailpit.

## Deploy to an Azure sandbox

Scripts and steps are in `docs/DEPLOY-AZURE.md` (API, worker, database, storage and live API docs; no web UI yet).

## Run everything in Docker

```bash
docker compose up --build   # db, azurite, migrate, api, worker, web
npm run db:seed && npm run db:seed:demo   # from your machine, once
```

Inside Docker the API reaches Azurite as `azurite`, so in `.env` the connection string's
`BlobEndpoint` must be `http://azurite:10000/devstoreaccount1`, and
`AZURE_STORAGE_PUBLIC_ENDPOINT` must be `http://localhost:10000/devstoreaccount1` so browsers can
reach the photos.

## Checks

```bash
npm run lint
npm run typecheck
npm test            # empties the database in DATABASE_URL; seed again afterwards
npm run build
npx playwright install chromium   # once
npm run test:e2e    # against a running, freshly seeded app (E2E_BASE_URL, default :3000)
```

CI: `.github/workflows/ci.yml` runs on every pull request, `main` push, and manual dispatch. It installs
dependencies, generates Prisma Client, migrates the CI database, runs lint, typecheck and unit tests,
builds both apps and all three Docker targets (API, migrator, web), and lists the image tags in the run
summary. `.github/workflows/e2e.yml` runs Playwright against Docker Compose on `main` and by hand.
