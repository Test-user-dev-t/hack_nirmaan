# Deploying to an Azure sandbox (everything except the web UI)

What you get: the API, the worker (reminders, email, push), PostgreSQL, private file storage, and live
API docs (Swagger) at `<api address>/api/docs/`. The web app is not deployed yet.

Scripts are in `deploy/azure/`. They use the Azure CLI only (no Docker needed on your machine, images are
built in Azure).

## Before you start
1. Azure CLI installed (`az version`) and a subscription you can create resources in.
2. `az login`, then `az account list -o table` to find the subscription id.
3. `cp deploy/azure/sandbox.env.example deploy/azure/sandbox.env` and fill it in. Required: `AZ_SUBSCRIPTION`
   and `ADMIN_SEED_PASSWORD` (12+ characters; it becomes the password of the demo accounts, so do not reuse a
   real one). Email, push and the docs switch are optional.

## First deployment
```bash
cd deploy/azure
./deploy-all.sh        # runs the five steps below in order (about 15 to 20 minutes the first time)
```
Or one step at a time (recommended the first time, so any problem is easy to place):

| Step | Script | What it does |
| --- | --- | --- |
| 1 | `./01-provision.sh` | Resource group, container registry, storage account with a private container, PostgreSQL 16 (Burstable B1ms), Container Apps environment |
| 2 | `./02-build.sh` | Builds the API image and the tools image in Azure and pushes them to the registry |
| 3 | `./03-database.sh --seed` | Runs migrations as a one-off job, then loads demo accounts and projects (leave out `--seed` to only migrate) |
| 4 | `./04-deploy.sh` | Creates or updates the API (public address) and the worker (one copy, no address) |
| 5 | `./05-status.sh` | Shows addresses, checks `/api/health`, prints the docs address. `--logs` shows recent logs |

Then open `<api address>/api/docs/`, sign in with `POST /api/auth/sign-in/email` as `admin@nirman.org` (or
`partnership@nirman.org`, `ops@nirman.org`) and your `ADMIN_SEED_PASSWORD`, and use "Try it out".

## Updating after a code change
```bash
./02-build.sh && ./03-database.sh && ./04-deploy.sh
```
Migrations always run before the new code starts, as a separate step, never on app startup.

## What is created, and what it roughly costs
Resource group `<prefix>-sandbox-rg` in Central India: container registry (Basic), storage (LRS), PostgreSQL
Burstable B1ms with 32 GB, Container Apps environment, API app (0.5 vCPU, always one copy), worker app
(0.25 vCPU, always one copy) and two jobs (migrate, seed). Expect a few thousand rupees a month; the database and the
two always-on apps are most of it. Save money while idle: `az postgres flexible-server stop -g <rg> -n <server>`
(Azure restarts it after 7 days).

## Security in this setup
- The API is public while there is no web app (`API_INGRESS=external`). Sign-in is required for every route
  except health, sign-in and the docs. The demo accounts use your `ADMIN_SEED_PASSWORD`, not the public default;
  the seed refuses to run without it.
- The database accepts connections from Azure services only, over TLS. It has no open internet rule.
- Files are private. Browsers only get short-lived signed links.
- Passwords, the auth secret and the storage key are Container Apps secrets, not plain settings. The generated
  ones are also kept in `deploy/azure/.state/` on your machine (gitignored, owner-only). Do not share that
  folder. It is excluded from the image build.
- The docs page lists routes only; it never shows data. It loads no outside files. Set `API_DOCS=false` in
  `sandbox.env` and run `./04-deploy.sh` to hide it.
- Registry access uses the registry admin login. Fine for a sandbox; use managed identity for production.

## When the web app is deployed
Set `WEB_URL` (links in emails, browser photo uploads) and `API_INGRESS=internal` in `sandbox.env`, then run
`./01-provision.sh` (updates the storage CORS rule) and `./04-deploy.sh`.

## Remove everything
`./90-destroy.sh` deletes the whole resource group after you type its name. It cannot be undone.

## Not done yet
Custom domain and certificate, private networking for the database, Key Vault, GitHub Actions deployment,
alerts, and the web app. Database backups are Azure's default (7 days).

## Honest status
These scripts have not yet been run against a real subscription. What was checked: shell syntax, every `az`
command and option against the installed CLI's own help, the image builds, and the migrate and seed jobs
and the docs page inside the built images. Expect to fix small things on the first real run; run it step by step.
