/**
 * Load Nirmaan's sample Excel tracker into the database as a live-looking portfolio.
 *
 *   npm run db:seed:excel            (after npm run db:migrate and npm run db:seed)
 *
 * Runs once per database: a marker in the audit log stops a second run. Everything is written in
 * one transaction, so a failure leaves nothing behind. It never runs against production.
 *
 * Environment:
 *   EXCEL_SEED_FILE          another workbook with the same sheets (default: the sample in prisma/data)
 *   EXCEL_SEED_SHIFT_MONTHS  months to move every date forward (default: so the tracker's "as of"
 *                            month becomes this month)
 *   SEED_PASSWORD            password for every imported person (default: the local demo password)
 *
 *   EXCEL_SEED_DRY_RUN=1     show what would be imported, write nothing
 */
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { PrismaClient, type Prisma } from "@prisma/client";
import { hashPassword } from "better-auth/crypto";
import { assertSeedAllowed } from "../../src/modules/auth/seed-guard";
import { EMAIL_DOMAIN, buildPlan, type ImportPlan } from "./build";
import { isoDay, today, utcDate } from "./parse";
import { VERTICALS, readTracker, type VerticalKey } from "./workbook";

/** The last dated column in the sample ("Skills - Dashboard", status on 18 March 2026). */
const TRACKER_AS_OF = utcDate(2026, 2, 18);
const MARKER = { entityType: "seed", entityId: "excel-tracker", action: "imported" } as const;
const IMPORTER_EMAIL = `tracker-import@${EMAIL_DOMAIN}`;
const DEFAULT_FILE = fileURLToPath(new URL("../data/nirmaan-tracker-sample.xlsx", import.meta.url));
const CHUNK = 1000;

const prisma = new PrismaClient();

function shiftFromEnv(now: Date): number {
  const raw = process.env.EXCEL_SEED_SHIFT_MONTHS?.trim();
  if (raw) {
    const value = Number(raw);
    if (!Number.isInteger(value) || value < 0 || value > 60) {
      throw new Error("EXCEL_SEED_SHIFT_MONTHS must be a whole number from 0 to 60.");
    }
    return value;
  }
  const months = (now.getUTCFullYear() - TRACKER_AS_OF.getUTCFullYear()) * 12 + now.getUTCMonth() - TRACKER_AS_OF.getUTCMonth();
  return Math.max(0, months);
}

async function ensureTemplates(): Promise<Record<VerticalKey, string>> {
  const ids = {} as Record<VerticalKey, string>;
  for (const vertical of VERTICALS) {
    const existing = await prisma.programTemplate.findUnique({ where: { name: vertical.name }, select: { id: true } });
    const row =
      existing ??
      (await prisma.programTemplate.create({
        data: {
          name: vertical.name,
          siteLabel: vertical.siteLabel,
          description: `Nirmaan's ${vertical.name} programme, as listed in the Excel tracker.`,
        },
        select: { id: true },
      }));
    ids[vertical.key] = row.id;
  }
  return ids;
}

async function ensureImporter(): Promise<string> {
  const existing = await prisma.user.findUnique({ where: { email: IMPORTER_EMAIL }, select: { id: true } });
  if (existing) return existing.id;
  // No password and disabled: a name for records the import makes, never a login.
  const user = await prisma.user.create({
    data: {
      id: randomUUID(),
      name: "Tracker import",
      email: IMPORTER_EMAIL,
      emailVerified: true,
      role: "admin",
      disabledAt: new Date(),
      disabledReason: "System account that records the Excel tracker import. Nobody signs in as it.",
    },
    select: { id: true },
  });
  return user.id;
}

async function reportKind(key: string): Promise<string> {
  const row = await prisma.reportKind.findUnique({ where: { key }, select: { id: true } });
  if (!row) throw new Error(`Report kind ${key} is missing. Run npm run db:migrate first.`);
  return row.id;
}

async function inChunks<T>(rows: readonly T[], write: (chunk: T[]) => Promise<unknown>): Promise<void> {
  for (let i = 0; i < rows.length; i += CHUNK) await write(rows.slice(i, i + CHUNK));
}

async function write(plan: ImportPlan, importerId: string, summary: Prisma.InputJsonObject): Promise<void> {
  const passwordHash = await hashPassword(process.env.SEED_PASSWORD?.trim() || "NirmanDemo123!");
  await prisma.$transaction(
    async (tx) => {
      await inChunks(plan.users, (chunk) =>
        tx.user.createMany({ data: chunk.map((u) => ({ ...u, emailVerified: true })) })
      );
      await inChunks(plan.users, (chunk) =>
        tx.account.createMany({
          data: chunk.map((u) => ({ id: randomUUID(), accountId: u.id, providerId: "credential", userId: u.id, password: passwordHash })),
        })
      );
      await inChunks(plan.partners, (data) => tx.partner.createMany({ data }));
      await inChunks(plan.grants, (data) => tx.donorGrant.createMany({ data }));
      await inChunks(plan.projects, (data) => tx.project.createMany({ data }));
      await inChunks(plan.funding, (data) => tx.projectFunding.createMany({ data }));
      await inChunks(plan.sites, (data) => tx.site.createMany({ data }));
      await inChunks(plan.members, (data) => tx.projectMember.createMany({ data }));
      await inChunks(plan.milestones, (data) => tx.milestone.createMany({ data }));
      await inChunks(plan.activities, (data) => tx.activity.createMany({ data }));
      await inChunks(plan.kpis, (data) => tx.kpi.createMany({ data }));
      await inChunks(plan.commitments, (data) => tx.commitmentVersion.createMany({ data }));
      await inChunks(plan.planned, (data) => tx.plannedValue.createMany({ data }));
      await inChunks(plan.submissions, (data) => tx.submission.createMany({ data }));
      await inChunks(plan.kpiValues, (data) => tx.submissionKpiValue.createMany({ data }));
      await inChunks(plan.activityStates, (data) => tx.submissionActivityStatus.createMany({ data }));
      await inChunks(plan.reviews, (data) => tx.review.createMany({ data }));
      await inChunks(plan.comments, (data) => tx.comment.createMany({ data }));
      await inChunks(plan.dues, (data) => tx.reportDue.createMany({ data }));
      await inChunks(plan.audits, (data) => tx.auditLog.createMany({ data }));
      await tx.auditLog.create({ data: { ...MARKER, actorId: importerId, afterJson: summary } });
    },
    { maxWait: 10_000, timeout: 300_000 }
  );
}

function counts(plan: ImportPlan): Record<string, number> {
  return {
    people: plan.users.length,
    partners: plan.partners.length,
    projects: plan.projects.length,
    sites: plan.sites.length,
    memberships: plan.members.length,
    milestones: plan.milestones.length,
    activities: plan.activities.length,
    kpis: plan.kpis.length,
    plannedValues: plan.planned.length,
    updates: plan.submissions.length,
    kpiValues: plan.kpiValues.length,
    activityStatuses: plan.activityStates.length,
    comments: plan.comments.length,
    blockers: plan.comments.filter((c) => c.isBlocker).length,
    reportDues: plan.dues.length,
  };
}

async function main(): Promise<void> {
  assertSeedAllowed();
  const done = await prisma.auditLog.findFirst({ where: MARKER, select: { createdAt: true } });
  if (done) {
    console.log(`The Excel tracker was already imported on ${isoDay(done.createdAt)}. Nothing to do.`);
    return;
  }

  const file = process.env.EXCEL_SEED_FILE?.trim() || DEFAULT_FILE;
  const now = today();
  const shiftMonths = shiftFromEnv(now);
  const tracker = await readTracker(file);

  const dryRun = process.env.EXCEL_SEED_DRY_RUN === "1";
  const [templateIds, importerId, progress, annual] = dryRun
    ? [
        Object.fromEntries(VERTICALS.map((v) => [v.key, `dry-run-${v.key}`])) as Record<VerticalKey, string>,
        "dry-run-importer",
        "dry-run-progress",
        "dry-run-annual",
      ]
    : await Promise.all([ensureTemplates(), ensureImporter(), reportKind("PROGRESS"), reportKind("ANNUAL")]);
  const demo = await prisma.user.findMany({
    where: { email: { in: ["partnership@nirman.org", "ops@nirman.org"] } },
    select: { id: true, email: true },
  });
  const takenEmails = new Set((await prisma.user.findMany({ select: { email: true } })).map((u) => u.email));

  const plan = buildPlan(tracker, {
    shiftMonths,
    today: now,
    asOf: TRACKER_AS_OF,
    importerId,
    templateIds,
    reportKindIds: { progress, annual },
    demo: {
      partnershipId: demo.find((u) => u.email.startsWith("partnership@"))?.id ?? null,
      opsId: demo.find((u) => u.email.startsWith("ops@"))?.id ?? null,
    },
    takenEmails,
  });

  const summary = counts(plan);
  if (dryRun) {
    console.log(`Dry run: nothing written (dates would move forward ${shiftMonths} months).`);
    console.table(summary);
    for (const line of plan.log) console.log(`  - ${line}`);
    return;
  }
  await write(plan, importerId, {
    file: file === DEFAULT_FILE ? "prisma/data/nirmaan-tracker-sample.xlsx" : "EXCEL_SEED_FILE",
    shiftMonths,
    trackerAsOf: isoDay(TRACKER_AS_OF),
    counts: summary,
    skippedSheets: tracker.skipped.map((s) => `${s.sheet}: ${s.rows} rows`),
    log: plan.log,
  });

  console.log(`Imported the Excel tracker (dates moved forward ${shiftMonths} months).`);
  console.table(summary);
  console.log(`Left out (no place in the app yet): ${tracker.skipped.map((s) => `${s.sheet} (${s.rows} rows)`).join(", ")}.`);
  console.log(`\n${plan.log.length} notes about the import (also kept in the audit log):`);
  for (const line of plan.log.slice(0, 60)) console.log(`  - ${line}`);
  if (plan.log.length > 60) console.log(`  … and ${plan.log.length - 60} more.`);
  console.log(`\nImported people sign in with their @${EMAIL_DOMAIN} address and the seed password.`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
