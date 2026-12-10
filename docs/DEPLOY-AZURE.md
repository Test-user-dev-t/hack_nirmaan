# Deploying to an Azure sandbox

The backend deployment creates the API, worker (reminders, email, push), PostgreSQL, private file storage,
and live API docs. The web UI can be deployed as a public Container App with `07-web.sh`.

Scripts are in `deploy/azure/`. They use Azure CLI; `BUILD_MODE=local` and the web app build also need Docker.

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
Burstable B1ms with 32 GB, Container Apps environment, API app (0.5 vCPU, always one copy), optional web app
(0.5 vCPU, always one copy), worker app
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

## A new sandbox (for example a fresh training lab tomorrow)
A lab sandbox is thrown away when it expires, so the next one starts empty. The whole routine:
```bash
az login                                   # sign in to the NEW sandbox
cd deploy/azure
./00-new-sandbox.sh                        # reads the new account, writes sandbox.env, clears old generated names and passwords
# read the new account's rules (the script prints the commands): regions, a fixed environment name, jobs, builds
./deploy-all.sh                            # resources, build, database and demo data, API, worker, mail catcher, access file
```
Then open `deploy/azure/.state/ACCESS.md` for the addresses and passwords. Allow 25 to 30 minutes, mostly waiting on Azure.
- `00-new-sandbox.sh` changes nothing in Azure. It picks the subscription and the one resource group (or the one you
  name), finds a region where PostgreSQL can be created, makes a new demo password, and keeps your lab settings
  (`BUILD_MODE`, `MIGRATE_MODE`, `CAE_NAME`, `MAIL_CATCHER`, email and push settings) from the previous `sandbox.env`.
  It asks before replacing the old file (`--yes` skips the question).
- Starting on a new machine has no old `sandbox.env`, so those settings default to `auto`: the scripts try the normal
  path and fall back. The one thing `auto` cannot guess is a **fixed environment name**; if the lab requires one
  (the last one required `container-app-env`), set `CAE_NAME` in `sandbox.env` before `deploy-all.sh`.
- The old deployment disappears with the old sandbox, so there is nothing to clean up. If the old one is still alive,
  run `./90-destroy.sh` first, while its `sandbox.env` and `.state/` are still there.
- `./06-access.sh` rewrites `.state/ACCESS.md` at any time.

## Reading emails in Azure (mail catcher)
Set `MAIL_CATCHER="true"` in `sandbox.env` and run `./04-deploy.sh`. It adds a third app, `<prefix>-mail`, running
Mailpit (a fake mail server): the worker sends to it inside the environment (`smtp://<prefix>-mail:21025`, not
reachable from outside), and you read every email on its web page. The page is password protected (user `mail`,
password shown by `./05-status.sh` and kept in `.state/`). Nothing leaves Azure. Messages are kept in memory only
(up to 500) and disappear when the app restarts. Its layout follows the Microsoft Learn example "Use other TCP ports".
To try it: sign in as `donor.sahyog@example.org`, call `POST /api/donor/reports/{snapshotId}/messages`
(ids from `GET /api/donor/reports`), and within about a minute partnership and admin each get an email. Email is sent
only for the important kinds (see DECISIONS); a blocker, for example, reaches the in-app inbox only.
To use a real mail server instead, set `SMTP_URL` and `MAIL_FROM` and leave `MAIL_CATCHER` off.

## Restricted accounts (training labs and similar)
Some accounts forbid things the default path uses. Each has a setting in `sandbox.env`; the example file explains them.
- **Cannot create resource groups:** set `AZ_RESOURCE_GROUP` to the one you were given. The scripts then never create
  or delete the group; `90-destroy.sh` removes only what they created.
- **Only some regions or one fixed environment name:** `AZ_LOCATION`, `PG_LOCATION` (the database can live in another
  allowed region), `CAE_NAME` (for example `container-app-env`).
- **Azure cannot build images (ACR Tasks blocked):** `BUILD_MODE=local` builds with your own Docker and pushes.
  `auto` (default) tries Azure first and falls back.
- **Container Apps jobs not allowed:** `MIGRATE_MODE=local` runs the same tools image with your Docker, through a
  temporary database firewall opening for your machine's address (looked up with api.ipify.org), closed again
  straight afterwards, even on failure. `auto` (default) tries jobs first.
- The PostgreSQL create call is set to the small fixed setup some labs require (Burstable B1ms, 32 GB, P4, no autogrow,
  7-day backups, no geo-redundancy). Read your account's policies first: `az policy definition list`.

## Deploying the web app

After the backend is deployed, get the Container Apps environment domain and configure the public UI URL:

```bash
DOMAIN="$(az containerapp env show -g <resource-group> -n <environment> --query properties.defaultDomain -o tsv)"
# In sandbox.env:
WEB_URL="https://<prefix>-web.$DOMAIN"
API_INGRESS="internal"
```

Then run `./07-web.sh`. It updates storage CORS, switches the API to internal ingress, configures the API auth
URL for the UI, builds and deploys the Next.js image, and checks both the UI and its `/api/health` proxy.
The browser talks only to the UI; the API is reachable inside the Container Apps environment.

## Remove everything
`./90-destroy.sh` deletes the whole resource group after you type its name. It cannot be undone.

## Not done yet
Custom domain and certificate, private networking for the database, Key Vault, GitHub Actions deployment,
and alerts. Database backups are Azure's default (7 days).

## Status
Run end to end (including a funder question that arrived as emails in the Azure mail catcher) against a restricted training-lab subscription (East US, database in Central US): resources, local
image build and push, migrations and demo data, API and worker, health check, sign-in with the seed password, a
protected call, the docs page, and the worker's schedules. A normal subscription (jobs and cloud builds allowed) uses the
default path, which has been checked against the CLI's help but not run end to end.
