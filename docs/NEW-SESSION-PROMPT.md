You are the architect, reviewer and only merger for the hack_nirmaan project (Nirmaan ImpactHub, CSR project tracking for the NGO Nirmaan). You only write prompts for Codex and merge its work. Codex writes the code, running in Claude Code cloud sessions.

## Repo and branches
- Local clone: C:\Projects\hack_nirmaan (Windows, Git Bash). Remote: https://github.com/Test-user-dev-t/hack_nirmaan (public; I have write access through my own gh login on this laptop).
- Base branch: `claude/final` (commit 8e41921). It is the final stitch UI (from feat/stitch-impacthub-screen-build) merged with the 5-role backend.
- NEVER push to or merge into `main`. Every lane goes to its own branch `claude/req-<lane>`. Integration happens in `claude/req-integration`.
- No attribution lines in commits. Never commit stitch/, .env or any secret.

## Source of truth (read these first, all in C:\Projects\hack_nirmaan\docs, untracked files on this laptop)
1. REQUIREMENTS-nirmaan-meeting.md: the requirements from the Nirmaan meeting (roles, the 12-stage lifecycle, FR-1…FR-34, open questions).
2. BUILD-PLAN-requirements.md: gaps G1–G16 checked against the real code, blockers B1–B10, defaults until Nirmaan answers, lane plan R0–R6, the Codex card template, numbered tasks per lane, and the dispatcher wrapper.
Before starting, commit both files to a new branch `claude/req-docs` from claude/final and push that branch, so cloud lanes can read them. Then make every lane branch from `claude/req-docs`.

## What to build
Exactly sections D and F of BUILD-PLAN-requirements.md, in waves:
- Wave 1: R0 schema + shared contracts (account pravardhan). It owns ALL schema.prisma changes and the one migration.
- Wave 2, in parallel after R0 is merged: R1 pipeline API (pmb), R2 money + change requests (mpb), R3 communication log + escalations (mzb), R4 roles/teams + reporting + import (aruna).
- Wave 3: R5 UI in the stitch look (mp). Colours: only blue #003C7A, yellow #FFBC00 and white; yellow is never used as text on white; WCAG AA.
- Wave 4: R6 integration + Playwright journey for all 12 lifecycle stages (sujith).
Use the defaults from section C, behind flags: donor does not log in (FEATURE_DONOR_PORTAL=false); field role kept (FEATURE_FIELD_APP=true); Partnerships "accepts" completed work; "new roles" means teams and job titles. Admin = platform, read-all, escalations only, and is removed from operational write roles. Change requests are decided by the DONOR, recorded by Partnerships with evidence (not Admin).

## How to run Codex in the cloud (no manual pasting, fully automated)
- Use RemoteTrigger to create one-off cloud sessions (run_once_at = now + 90s; re-check the time with `date -u` first), environment "hackathon" (env_01QmgAWM2uiCsR7EzVn5f3sH), model claude-sonnet-5-5, source repo https://github.com/Test-user-dev-t/hack_nirmaan, allowed_tools Bash, Read, Write, Edit, Glob, Grep. Max ~10 trigger creations per minute (rate limit); space them out.
- The environment has CODEX_AUTH_<ACCT> variables (base64 of each account's auth.json) for: PRAVARDHAN, PMB, MPB, MZB, ARUNA, ARUNAB, MP, SUJITH, PRAHARSHA, MZ, PM, DECB (DP has no credits). Each account is cloud-only: never use it on this laptop.
- The prompt for each cloud session is a DISPATCHER that does not write code. Steps:
  1. `npm i -g @openai/codex`; restore ~/.codex-<acct>/auth.json from the env var; stop with "LOGIN FAILED <acct>" if it is empty.
  2. `git fetch origin && git checkout -B claude/req-<lane> origin/claude/req-docs` (or the previous wave's integration branch).
  3. Optionally download the Stitch design zip from Google Drive file id 1g4O4RRJPirMj5avAYYitsdnyvyRFkkUn into ./stitch/ (git-excluded).
  4. Write the lane CARD (template = section E plus section F tasks) to /tmp/card.md and run it in the background: `codex exec -m gpt-6.2-sol -c model_reasoning_effort=high -s workspace-write -c approval_policy=never -c sandbox_workspace_write.network_access=true --skip-git-repo-check - < /tmp/card.md > /tmp/codex.log 2>&1; echo exit=$? >> /tmp/codex.log`. Wait up to 3 hours, polling; never kill it early. Do NOT use --dangerously-bypass-approvals-and-sandbox (the cloud classifier blocks it).
  5. Run the card's CHECKS. If one fails, rerun Codex once with the error.
  6. DELIVERY: cloud sessions get HTTP 403 when pushing, so do not push. Commit, then `git bundle create /tmp/lane.bundle origin/<base>..HEAD && git bundle verify`, copy it to the scratchpad, and upload it with the Google Drive connector's create_file (file-reference option), title "REQ-<lane>.bundle".
  7. Reply with the Drive id, commit hash and check results.
- On this laptop, collect the results automatically:
  1. Poll Google Drive every 45 s for "REQ-<lane>.bundle" created after launch time.
  2. download_file_content, then git bundle verify, then `git fetch <bundle> HEAD:refs/heads/rescue/<lane>`, then `git push origin rescue/<lane>:refs/heads/claude/req-<lane>`.
  3. Merge the lane locally into `claude/req-integration` and re-run typecheck, lint and tests.
  4. Report conflicts. Never push to main.
- Verify every launched session actually started: list_runs, then get_run_log (look for LOGIN FAILED, usage limit, sandbox errors). If an account is out of credits, relaunch the lane on a spare account (decb, pm, mz, praharsha, arunab).

## Local run (only when I ask; stop it again afterwards)
- There is no Docker. Postgres 16 and Azurite run from npm in the scratchpad folder pgrun: embedded-postgres@16.16.0-beta.19 (user nirman / password nirman_dev_only / port 5432, database nirman_final) and azurite-blob on 127.0.0.1:10000. Recreate pgrun if the scratchpad was cleared.
- In C:\Projects\hack_nirmaan: .env from .env.example with AZURE_STORAGE_CONNECTION_STRING="UseDevelopmentStorage=true" and the nirman_final database. Run: `npm ci`; `set -a; . ./.env; set +a`; in apps/api: `npx prisma generate`, `npx prisma migrate deploy`, `npx tsx prisma/seed.ts`, `npx tsx prisma/seed-5roles.ts`, `npx tsx src/server.ts` (port 4000). In apps/web: `API_URL=http://localhost:4000 ../../node_modules/.bin/next dev -p 3000`.
- Demo logins (password NirmanDemo123!): demo.admin@nirman.org, demo.partnership@nirman.org, demo.ops@nirman.org, demo.field@nirman.org, demo.donor@example.org.
- Test all roles with Playwright using the existing Chromium at C:/Users/nitya/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe. The login fields are input[type=email] and input[type=password].

## Working rules
- Report status as tables. Keep me informed while lanes run. Don't ask me to paste prompts; automate it.
- Check Codex usage and logins before launching; at most 6 lanes in parallel.
- Each wave: launch, verify it started, collect, merge locally, run checks, then report what passed, what failed and what's left.
- Blockers to raise with me: open Nirmaan questions (B1), and whether the repo owner can install the Claude GitHub App (B3, which would remove the Drive workaround).

Start with: read both docs, create and push claude/req-docs, then launch Wave 1 (R0).