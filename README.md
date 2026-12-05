# hack_nirmaan

CSR project activity and progress tracking for Nirman. Rules: `AGENTS.md`.

- `apps/web`: Next.js screens
- `apps/api`: Express API, Prisma, Better Auth
- `packages/shared`: schemas and types used by both

## Run locally

```bash
cp .env.example .env   # then set AZURE_STORAGE_CONNECTION_STRING (Azurite development string)
npm install
docker compose up -d db azurite
npm run db:generate
npm run db:migrate:deploy
npm run db:seed
npm run dev            # web on :3000, API on :4000
```

Open http://localhost:3000. Demo logins: `admin@nirman.org`, `partnership@nirman.org`,
`ops@nirman.org`, password `NirmanDemo123!`.

## Run everything in Docker

```bash
docker compose up --build   # reads secrets and storage settings from .env
npm run db:seed             # from your machine, once
```

Inside Docker the API reaches Azurite as `azurite`, so for photo uploads the connection string's
`BlobEndpoint` must use `http://azurite:10000/devstoreaccount1`, and
`AZURE_STORAGE_PUBLIC_ENDPOINT` must stay `http://127.0.0.1:10000/devstoreaccount1`.

## Checks

`npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.
`npm test` empties the database in `DATABASE_URL`; seed again afterwards.
