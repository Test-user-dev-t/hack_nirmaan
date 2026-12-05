# PROGRESS

Last updated: 2026-12-05 (by: AI)

## Status snapshot
Phase: Day 0, skeleton. Domain schema NOT frozen (waiting on discovery).

## Done
- Blueprint v0.3 agreed (`docs/BLUEPRINT.md`)
- Repo created
- Issue #1 (`feat/1-skeleton`): Next.js App Router + TypeScript + Tailwind + shadcn/ui + Prisma + Postgres + Better Auth email/password login (`admin`, `partnership`, `ops`), `disableSignUp: true`, `TRUST_PROXY` (`advanced.trustedProxyHeaders`), production seed guard, `isProjectMember` placeholder, `/api/health` probe, seeded demo users, protected `/dashboard` route, role badge in header, unit tests
- Issue #2 (`feat/2-docker-compose`): Multi-stage `Dockerfile`, separate `migrate` service running `prisma migrate deploy`, and stateless `app` service in `docker-compose.yml`
- Issue #3 (`feat/3-ci`): GitHub Actions CI workflow (install, Prisma generate, lint, typecheck, test, Docker image build)
- Issue #4 (`feat/4-blob-upload`): Private Azure Blob / Azurite upload round-trip with short-lived write & read SAS URLs, `/api/storage/confirm` checking stored size/MIME/magic-bytes (deleting on mismatch), Postgres `uploaded_photo` metadata, env-only storage config, local-only container/CORS bootstrap, and dashboard upload card

## In progress
| Slice | Owner (human / AI) | Branch | Notes |
| --- | --- | --- | --- |
| #1 App skeleton + login | AI | `feat/1-skeleton` | PR open for review |
| #2 Docker Compose for full app | AI | `feat/2-docker-compose` | PR open for review |
| #3 CI pipeline | AI | `feat/3-ci` | PR open for review |
| #4 Blob upload round-trip | AI | `feat/4-blob-upload` | PR open for review |

## Next
1. Merge #1–#4 into `main`
2. Deploy to Azure Container Apps (issue #5, after #1–#4 are merged)

## Blockers / waiting on
- Confirm with organizers: Azure provided?
- Ask Nirman for one real spreadsheet and one real donor report

## Open questions
See "Open questions for Nirman" in `docs/BLUEPRINT.md`.
