# API audit — 10 December 2026

Audit of `apps/api` (16,638 lines of TypeScript, 44 Prisma models, 14 enums, 151 tests across 24
files), plus the changes made as a result.

## Headline

This codebase was not unfinished. There are **zero** `TODO`, `FIXME`, `HACK` or `XXX` markers, no
dead routes, no stubbed handlers, and no missing CRUD. Errors are standardised through one
`ApiError` type and one handler, every raw SQL statement is a parameterised tagged template,
advisory locks are used correctly around the money and reminder paths, and every router applies
`requireSession` — I checked all 19 of them individually rather than trusting a grep.

So the work below is a **hardening pass**, not a completion pass. Six real defects fixed — five in
the API, one spanning the API and `@nirman/shared` — plus a dependency upgrade that clears both
critical advisories. One earlier finding is retracted; it was an artefact of auditing a workspace
member without its root manifest.

---

## Completed work

### 1. RETRACTED — `vitest` was never missing

My first pass flagged `vitest` and `vite` as undeclared, because `apps/api/package.json` runs
`vitest run` and declares neither. That was wrong. They are declared in the **workspace root**
manifest, which was not part of the archive I was given, and npm hoists them. `npm test` always
worked.

I added them to `apps/api/package.json` on the strength of that mistake and have now removed them
again — `apps/api/package.json` carries no `vitest` or `vite` entry, exactly as it did when you sent
it. The real issue hiding underneath is in item 8 instead: the root pins `vitest@^3.1.4`, and 3.x
carries both CRITICAL advisories.

Lesson for the audit itself: a workspace member cannot be judged without its root manifest. Every
other finding below was verified against code I could actually read.

### 2. Every photo read scanned the entire evidence table — fixed

`src/modules/storage/service.ts`

`assertCanReadPhoto()` built the caller's full visibility filter, which called `projectPhotoNames()`,
which ran an **unbounded** `findMany` over every `evidence` row in every project the user belongs
to, loaded all of those blob keys into Node, and sent them back to Postgres as one giant
`blobName IN (...)` list — in order to answer a yes/no question about **one** blob.

Against the real tracker (475 projects, months of evidence per site) that is tens of thousands of
rows marshalled on every single photo view.

`projectPhotoNames()` now takes an optional `only` list, and `assertCanReadPhoto()` passes the one
blob name it is actually asking about, turning a full scan into an indexed lookup. `distinct` was
added so the list endpoint stops carrying duplicates. The list endpoint's filter is still broad —
see *Known limits* below for why that one can't be fixed without a schema change.

### 3. A database blip restarted every container — fixed

`src/modules/health/routes.ts`

There was one probe, `/health`, and it queried Postgres. If that is wired to a liveness probe, a
ten-second database hiccup makes the orchestrator **kill and restart every replica**, turning a
brief outage into a restart storm — and the restarted containers immediately fail the same check.

Split into three:

| Endpoint | Purpose | Touches Postgres |
|---|---|---|
| `/health/live`, `/api/health/live` | Liveness — is the process alive? | No |
| `/health/ready`, `/api/health/ready` | Readiness — should it get traffic? | Yes |
| `/health`, `/api/health` | Unchanged, kept for compatibility | Yes |

The existing probe behaves exactly as before, so nothing deployed today breaks.

### 4. Shutdown could hang indefinitely — fixed

`src/server.ts`

`server.close()` only calls back once every connection has finished. One slow request, or one
browser holding a keep-alive socket, and the process never exited — it just waited to be
`SIGKILL`ed, dropping whatever was in flight.

The server now:

- fails readiness **first**, so the load balancer drains it before any connection is closed;
- allows in-flight requests `SHUTDOWN_GRACE_MS` (default 15s, below Container Apps' 30s) and then
  exits anyway;
- closes idle keep-alive sockets instead of waiting on them;
- exits immediately on a second `SIGTERM`;
- sets `keepAliveTimeout`/`headersTimeout` above the typical load-balancer idle timeout, which
  avoids the 502s that come from the server closing a socket the balancer is still reusing;
- logs and drains on `unhandledRejection` and `uncaughtException` rather than serving traffic from
  a process in an unknown state.

### 5. Twenty foreign keys the code filters on had no index — fixed

Postgres indexes the *referenced* side of a foreign key, never the referencing column. Every query
scoped to a site, a grant, a funder, a checker or a milestone was a sequential scan.

I did not blanket-index all 35 unindexed foreign keys. I counted how often each column actually
appears in a `where` clause across the codebase and indexed only those — twenty. Pure audit-trail
columns (`recordedById`, `issuedById`, `generatedById`, `changedById`, `disabledById`,
`invitedById`, `resolvedById`, `reviewerId`, `createdById`, `cancelledById`) are never filtered on,
so indexing them would only have cost write throughput.

Added to `prisma/schema.prisma` and to `prisma/migrations/20261210120000_fk_indexes/migration.sql`:

```
project.programTemplateId          comment.submissionId / activityId / milestoneId / siteId
project_member.siteId              fund_receipt.grantId
activity.siteId                    expense_entry.milestoneId / siteId
kpi.milestoneId                    submission_check.checkerId
commitment_acknowledgement.userId  expense_check.checkerId
submission_kpi_value.siteId        report_acknowledgement.partnerId / userId
notification_preference.userId     report_message.partnerId / authorId
```

All use `CREATE INDEX IF NOT EXISTS`, so the migration is safe to re-run. `CONCURRENTLY` is
deliberately **not** used because Prisma wraps each migration in a transaction; if this table gets
large enough that the lock matters, run these by hand outside Prisma.

### 6. Sign-in had no body or password length limit — fixed

`packages/shared/src/roles.ts`, `apps/api/src/http/middleware.ts`, `apps/api/src/app.ts`

Two halves of the same gap.

`signInSchema.password` was `z.string().min(8)` with **no maximum**, while `createPersonSchema` a
few lines below caps the same field at 128 — the asymmetry is what gives it away as an oversight
rather than a decision. More importantly, Better Auth reads the raw request, so it is mounted
*before* `express.json({ limit: "100kb" })` and that limit never applied to the auth routes at all.
A sign-in body was therefore unbounded, and every attempt costs a password hash.

The rate limiter (20 POSTs per minute per address, successful requests not counted) already bounded
the damage, which is why this is modest rather than severe — but it is cheap amplification and the
fix is trivial.

- `signInSchema` now caps password at 128 and email at 254, matching `createPersonSchema`.
- New `limitAuthBody` middleware caps the auth routes at 16 KB. It does not consume the body —
  Better Auth still needs to read it — so it checks `Content-Length` first and then counts the
  stream, destroying the request if a chunked body without a declared length runs over.

Covered by a new case in `packages/shared/src/__tests__/roles.test.ts`. All 13 shared tests pass.

### 7. No environment template — fixed

The code reads **28** environment variables and nothing documented them. Added `.env.example`,
grouped by required / server / storage / worker / email / push / seeding, with a note on what each
one does and which are safe to leave empty.

---

### Note on `@nirman/shared`

The shared package was audited too, not just compiled. Findings: the cursor encoding is opaque and
bounded (`\d{1,9}`), `plainSearch` escapes `LIKE` wildcards, `appPathSchema` blocks
protocol-relative redirects with `^\/(?!\/)`, and `isAllowedPushEndpoint` is a correct SSRF guard —
HTTPS only, no credentials, no port, and host suffixes matched as `endsWith("." + suffix)` rather
than the naive `endsWith(suffix)` that would have let `evil-google.com` through. 24 of 27 string
schemas were already length-capped. The three that were not are fixed in item 6 above.

## Removed / refactored

Nothing was removed. I found no dead routes, no overlapping endpoints and no redundant modules
worth consolidating. The `src/modules/<name>/{routes,service,queries}.ts` layout is consistent and
the dependency direction is clean — routes never query Prisma directly except for trivial lookups,
and all access rules live in `src/lib/permissions.ts` rather than being scattered through handlers.

I deliberately left the architecture alone. Restructuring a codebase this coherent would have
produced a large diff and no benefit.

---

## Additions

- `.env.example` — 28 variables documented.
- `prisma/migrations/20261210120000_fk_indexes/` — the index migration.
- Three tests in `src/modules/health/__tests__/health.test.ts` covering liveness without a database
  call, readiness failing when Postgres is down, and readiness failing while draining whilst
  liveness still passes.
- `setShuttingDown()` exported from the health module so the server can fail readiness on `SIGTERM`.

---

## Verified, not changed

Things I checked carefully and found correct — listed so you know they were looked at:

- **All 19 routers apply `requireSession`.** An automated scan flagged ~30 routes as unguarded; all
  were false positives from router-level `.use(requireSession)`. Verified by reading each file.
- **SQL injection.** Every `$queryRaw`/`$executeRaw` is a tagged template with bound parameters.
  `plainSearch()` correctly escapes `%`, `_` and `\` before `LIKE`.
- **Disabled users.** `resolveSession()` rejects a user with `disabledAt` on *every* request, not
  just at sign-in, so disabling someone takes effect immediately on their existing session.
- **Upload verification.** `verifyUploadedPhoto()` checks blob ownership by prefix, refuses blobs
  already attached as evidence, inspects real size and magic bytes, and deletes the blob on failure
  — in that order, so a bad file can't delete submitted evidence.
- **The role boundary.** `routeRefusal()` runs before routing, so a donor can never write and
  neither outside role can reach staff surfaces even if a check deeper down were missed.
- **Append-only enforcement.** Fifteen tables carry `BEFORE UPDATE OR DELETE` triggers, plus three
  separate maker-checker triggers. This is enforced in the database, not just the application.
- **Concurrency.** `pg_advisory_xact_lock` around receipt correction, grant scheduling and the
  reminder job; `SELECT ... FOR UPDATE` on grant rows before allocation.
- **No unbounded list queries** other than the storage one fixed above.

---

## Known limits (not fixed, deliberately)

**`photoVisibility()` is still broad for the photo list endpoint.** `uploaded_photo` and `evidence`
are joined on the blob *name*, with no foreign key between them, so Prisma cannot express the check
as a relation filter — and the filter is what decides the page, so it can't be narrowed the way the
single-photo path was. The clean fix is to finish retiring `uploaded_photo` (below). I did not
attempt it without being able to run the test suite.

**`uploaded_photo` is a legacy table that was never retired.** `Evidence` superseded it, but the
whole storage module still writes to and reads from `uploaded_photo`, and that model has
`uploadedById` with **no relation to `User`** — a dangling foreign key with no referential
integrity. Completing the expand/contract migration would fix both this and the limit above. It
touches the storage module, the seeds and several tests, so it belongs in its own change with the
suite running.

**`user.role` defaults to `"ops"`** in the Better Auth config. Public sign-up is disabled so this is
not currently reachable, but if a new creation path is ever added that forgets to set a role, the
new account silently becomes staff. A least-privilege default would be safer.

---

### 8. Dependency upgrades and advisories — partly fixed

`npm audit` on the delivered archive reported **15 advisories: 2 critical, 6 high, 7 moderate**.
After this pass: **9 advisories, 0 critical, 4 high**.

Upgraded (all verified by a clean bundle build):

```
express            5.2.1  -> 5.3.0
better-auth        1.7.29 -> 1.7.30
express-rate-limit 8.7.0  -> 8.7.5
nodemailer         10.6.5 -> 10.6.6
helmet             8.3.0  -> 9.0.0     (major: default security headers changed)
esbuild            0.25   -> 0.28.2    (dev)
tsx                4.19.4 -> 4.23.15   (dev)
supertest          7.2.2  -> 7.3.2     (dev)
vitest             3.x    -> 5.1.2     (dev; 3.x carried both criticals)
```

**Action required from you — `overrides` cannot ship in this archive.** npm resolves `overrides`
only from the workspace **root** `package.json`, which is not part of what I was given. Add this
block to your root manifest, then `rm -rf node_modules package-lock.json && npm install`:

```json
"overrides": {
  "unzipper": "^0.12.5",
  "uuid": "^11.1.1"
}
```

That clears the `unzipper` **Zip Slip arbitrary file write** and the `uuid` bounds-check advisory
inside the exceljs tree, both of which have no upstream fix (exceljs 4.4.0 is current; npm's
suggested "fix" of exceljs 1.7.0 is a downgrade). Verified here: a clean install resolves
`unzipper@0.12.5` and `uuid@11.1.1`, the bundle builds, and the shared suite stays green at 13/13.

**Not upgraded: Prisma 6 -> 7.** The four remaining HIGH advisories are all one chain —
`prisma` -> `@prisma/config` -> `deepmerge-ts` (stack exhaustion) and `effect` (ReDoS) — and only
Prisma 7 clears them. I did not do it, for two reasons:

1. **It is not reachable from a request.** `@prisma/config` is the CLI's configuration loader. The
   running server imports `@prisma/client` and never loads it. The same is true of the `unzipper`
   finding above: `reports/excel.ts` only *writes* workbooks, and the only code that *reads* one is
   `prisma/seed-excel/`, a seed script. Neither advisory is in the HTTP path.
2. **I could not verify it even once.** Prisma 7 requires a `prisma.config.ts` (the deprecation
   warning for `package.json#prisma` already fires on 6.19), an explicit generator `output`, and
   possibly import changes across the codebase. With engine downloads blocked I have no typecheck,
   no client and no test suite — it would have been an unverified edit to the data layer of the
   whole application.

Do it as its own change, on a branch, with Postgres up and the full suite running.

## Round two — fixes from external review

A second reviewer went over this pass. Four of its findings were correct and are fixed here.

**R1. `getProjectMoney` queried three tables twice** (`src/modules/money/service.ts`). It called
`loadMoneyTotals(id)` *and*, in the same `Promise.all`, `loadFunding`, `fundReceipt.findMany` and
`expenseEntry.findMany` — while `loadMoneyTotals` internally fetches exactly those three. Six
queries where three suffice, on every money page load. `loadMoneyTotals` now takes an optional
`rows` argument; `getProjectMoney` passes the richer rows it already read. Its six other callers are
untouched — the parameter is optional, and when rows are supplied the `until` cut-off is applied in
memory instead of in SQL, so the result is identical either way.

**R2. The photo list still scanned twice.** My first fix narrowed the single-photo path but missed
that `GET /api/storage/photos` runs `listPhotosForUser` and `countPhotosForUser` in parallel, each
building its own filter — so a partnership user triggered the unbounded evidence scan *twice*. The
route now builds the filter once with `photoFilterFor()` and passes it to both. The scan itself is
still unbounded for the list (see *Known limits*); it now happens once instead of twice.

**R3. `limitAuthBody` put the request into flowing mode.** Attaching `req.on("data")` to count a
chunked body switches the stream to flowing before `toNodeHandler(auth)` attaches its own listener.
It happened to work because everything between them is synchronous — but anyone inserting async
middleware later would have silently truncated sign-in bodies. It also called `req.destroy()`,
aborting the connection instead of answering. Rewritten to read `Content-Length` only, with no
listener: over the limit is `413`, a `Transfer-Encoding` body with no declared length is `411`
(which is what that status is for), and nothing else is touched. Every client that posts a JSON
string sets Content-Length, so 411 is unreachable in normal use. Adds `length_required` to
`ApiErrorCode`.

**R4. One redundant index.** `NotificationPreference.userId` is the primary key, so Postgres already
maintains a unique index on it and my `@@index([userId])` was pure cost. Removed from the schema and
the migration, which now creates 19 indexes rather than 20. I re-checked the other nineteen against
every `@id`, `@unique` and composite in the schema — this was the only one.

The review's two remaining points — the `"ops"` default role and the observability/rate-limit/timeout
gaps — were already recorded below and in *Known limits*, and I agree with both.

## Round three — observability

The gap I named as the largest and then only documented. Now built.

**Structured logging.** `src/lib/logger.ts`. Every line is JSON on stdout with a stable shape
(`level`, `time`, `service`, `env`, `message`), which Container Apps, Log Analytics and Datadog all
parse without a mapping layer. `LOG_PRETTY=true` gives readable output locally and nowhere else.
All 17 `console.log`/`console.error` calls are gone.

**Correlation across every layer.** `src/http/request-context.ts` runs first on every request. It
takes the inbound `x-request-id` when there is one and generates one otherwise, echoes it on the
response, and carries it in `AsyncLocalStorage` — so a warning written five calls deep inside a
service identifies the request that caused it, without threading an argument through every
function. Once the session resolves, `userId` and `role` join the context.

**Request IDs reach the caller.** Every error body now carries `requestId`, matching the
`x-request-id` header and the server log line. Someone reporting a problem can quote it and the
exact failure is one query away. This is the Stripe and Twilio pattern, and it is the single thing
that makes production support possible.

**W3C Trace Context, by hand.** `traceparent` is parsed on the way in and reissued on the way out,
so the trace id is shared with the proxy and the web app and appears on every log line.

I did **not** pull in the OpenTelemetry SDK, and this was a judgement call worth stating. The SDK
monkey-patches HTTP and Prisma at require time. I cannot run this application, so I could not have
verified that it still boots — and a failure there stops the process starting at all, which is the
worst outcome to risk on an unverifiable change, days before a demo. Parsing the header costs
nothing, cannot fail at startup, and delivers what matters day to day: one id shared across
services. To adopt real spans later, initialise the OTel SDK in `server.ts` ahead of every other
import and read the active trace id inside `traceIdFrom`. Nothing else changes.

**Secrets never reach the log pipeline.** Cookies, authorization headers, `password`, `token`,
`secret`, `DATABASE_URL`, `BETTER_AUTH_SECRET`, `VAPID_PRIVATE_KEY` and `SMTP_URL` are redacted at
any nesting depth. A log pipeline is a copy of your data under different access rules, so this has
to happen before anything leaves the process.

**Health probes are excluded** unless they fail, so the log is not three-quarters probe noise.

**11 new tests, and they run.** `src/lib/__tests__/logger.test.ts` covers context propagation
through nested calls, isolation between concurrent requests, rejection of malformed or injected
inbound ids, and the full traceparent matrix including the all-zero case the spec defines as "no
trace". The logger has no Prisma dependency, so unlike the rest of the suite these execute here —
11/11 passing.

New dependency: `pino` (and `pino-pretty` as a dev dependency). New variables: `LOG_LEVEL`,
`LOG_PRETTY`, both documented in `.env.example`.

## Not covered by this pass

This was a defect audit, not a non-functional-requirements review. The following are real gaps
against an enterprise bar and none of them were addressed:

**Metrics.** Logging and correlation are done (round three above), but there are still no metrics:
no request counters, no latency percentiles, no saturation signals. Prometheus or an OTLP metrics
exporter is the next step.

**Timeouts.** No statement timeout, no connection timeout, no pool configuration on the Prisma
client. One slow query can hold a request and a connection indefinitely.

**Rate limiting is per replica.** Counters live in memory, so the effective limit is
`AUTH_RATE_LIMIT_MAX × replica count`. Fine at one replica, wrong at four. Needs a shared store.

**No `HEALTHCHECK` in the Dockerfile**, no documented resource limits, no runbook, no migration
rollback procedure, no backup/restore procedure.

**No load testing, no coverage measurement, no N+1 analysis** beyond the two cases fixed above.
Pagination is offset-based, which degrades on deep pages — fine for 475 projects, less so for
`audit_log` after a year.

**Compliance.** The schema has an `FCRA` fund origin, which carries statutory record-keeping and
data-residency obligations in India. Nothing in this pass considered them.

## Setup and migration notes

```bash
# 1. Install (from the repository root — this package is a workspace member)
npm ci

# 2. Environment
cp apps/api/.env.example .env     # then fill in BETTER_AUTH_SECRET at minimum

# 3. Generate the client and apply migrations, including the new index migration
npm run db:generate -w @nirman/api
npm run db:migrate -w @nirman/api          # or db:migrate:deploy in a deployed environment

# 4. Verify
npm run typecheck -w @nirman/api
npm test -w @nirman/api                    # needs Postgres on DATABASE_URL
npm run build -w @nirman/api
```

**New optional variable:** `SHUTDOWN_GRACE_MS` (default `15000`). Keep it below your platform's
termination grace period.

**Probe changes:** point your liveness probe at `/health/live` and your readiness probe at
`/health/ready`. `/health` still works unchanged, so this can be done whenever convenient.

**The index migration** adds twenty indexes to existing tables. On a small database it is instant.
On a large one each `CREATE INDEX` takes a brief exclusive lock; schedule accordingly or run them
with `CONCURRENTLY` by hand outside Prisma.

---

## What I could not verify here

`prisma generate` requires downloading engine binaries from `binaries.prisma.sh`, which this
sandbox's network policy blocks. Without the generated client there are no Prisma types, so
`tsc --noEmit` reports ~430 errors that are **all** artefacts of the missing client, and the test
suite cannot start (`Prisma.Decimal is not a constructor`).

What I did verify: the full esbuild bundle of `src/server.ts` and `src/worker.ts` builds clean
after every change, which proves the entire module graph resolves, including all 82 imports from
`@nirman/shared`. The shared package itself typechecks clean on its own (`tsc --noEmit`, exit 0).

Please run `npm run typecheck` and `npm test` once on your machine before deploying. My changes are
deliberately conservative — additive migrations, one scoped query change, and process lifecycle
code — specifically because I could not lean on the type checker.
