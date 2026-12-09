import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import {
  REPORT_TEMPLATE_VERSION, draftReportSchema, markReportSentSchema, readFeatureFlags, reportWorkflowParamsSchema, toDateOnly,
  type ReportData, type ReportStatus, type ReportWorkflowDto,
} from "@nirman/shared";
import { z } from "zod";
import { ApiError } from "@/http/errors";
import { writeAudit, type AuditRequestMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { AuthorizationError, assertHasRole, assertProjectAccess, type AuthenticatedUser } from "@/lib/permissions";
import { reportIssued } from "@/modules/notifications/events";
import { deleteBlob, uploadBlob } from "@/modules/storage/blob";
import { renderReportPdf } from "./pdf";
import { resolveReportData } from "./resolve";
import { loadImages } from "./service";

interface Period {
  projectId: string;
  periodStart: Date;
  periodEnd: Date;
}

const includeIssue = { issue: { select: { issuedAt: true } } } as const;
type Snapshot = Prisma.ReportSnapshotGetPayload<{ include: typeof includeIssue }>;

function workflowDto(row: Snapshot): ReportWorkflowDto {
  const sent = row.sentToDonorAt ?? row.issue?.issuedAt;
  return {
    id: row.id, projectId: row.projectId, periodStart: toDateOnly(row.periodStart), periodEnd: toDateOnly(row.periodEnd),
    versionNo: row.versionNo, status: sent ? "SENT" : row.status, draftedById: row.draftedById,
    sentToDonorAt: sent?.toISOString() ?? null,
  };
}

export async function listReportWorkflow(projectId: string, status?: ReportStatus): Promise<ReportWorkflowDto[]> {
  const rows = await prisma.reportSnapshot.findMany({
    where: { projectId },
    orderBy: [{ periodEnd: "desc" }, { periodStart: "desc" }, { versionNo: "desc" }],
    include: includeIssue,
  });
  const seen = new Set<string>();
  return rows.flatMap((row) => {
    const item = workflowDto(row);
    const period = `${item.periodStart}:${item.periodEnd}`;
    if (seen.has(period)) return [];
    seen.add(period);
    return !status || item.status === status ? [item] : [];
  });
}

async function lockPeriod(tx: Prisma.TransactionClient, { projectId, periodStart, periodEnd }: Period) {
  const key = `report-workflow:${projectId}:${toDateOnly(periodStart)}:${toDateOnly(periodEnd)}`;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;
}

async function latestWorkflow(tx: Prisma.TransactionClient, period: Period) {
  return tx.reportSnapshot.findFirst({
    where: { ...period, draftedById: { not: null } },
    orderBy: { versionNo: "desc" },
  });
}

async function nextVersion(tx: Prisma.TransactionClient, period: Period) {
  const rows = await tx.reportSnapshot.aggregate({ where: period, _max: { versionNo: true } });
  return (rows._max.versionNo ?? 0) + 1;
}

async function writeVersion(
  tx: Prisma.TransactionClient, data: Prisma.ReportSnapshotUncheckedCreateInput,
  previous: { id: string; status: ReportStatus } | null, actor: AuthenticatedUser, meta: AuditRequestMeta,
) {
  const row = await tx.reportSnapshot.create({ data, include: includeIssue });
  const dto = workflowDto(row);
  await writeAudit(tx, {
    actorId: actor.id, entityType: "report_snapshot", entityId: row.id, action: "create",
    ...(previous ? { before: { id: previous.id, status: previous.status } } : {}),
    after: { ...dto, pdfBlobKey: row.pdfBlobKey || null }, ...meta,
  });
  return dto;
}

function handleVersionConflict(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    throw new ApiError(409, "conflict", "The report changed while saving. Refresh its workflow and try again.");
  }
  throw error;
}

export async function draftReport(
  actor: AuthenticatedUser, projectId: string, input: unknown, meta: AuditRequestMeta,
): Promise<ReportWorkflowDto> {
  const dates = draftReportSchema.parse(input);
  const period = { projectId, ...dates };
  const data = await resolveReportData(projectId, dates);
  try {
    return await prisma.$transaction(async (tx) => {
      await lockPeriod(tx, period);
      const previous = await latestWorkflow(tx, period);
      if (previous && (previous.status === "SUBMITTED" || previous.status === "FINALISED")) {
        throw new ApiError(409, "conflict", "Partnerships is already processing this report.");
      }
      return writeVersion(tx, {
        ...period, versionNo: await nextVersion(tx, period), status: "DRAFT", draftedById: actor.id,
        generatedById: actor.id, templateVersion: REPORT_TEMPLATE_VERSION, pdfBlobKey: "",
        dataJson: data as unknown as Prisma.InputJsonValue,
      }, previous, actor, meta);
    });
  } catch (error) {
    handleVersionConflict(error);
  }
}

const transitions = {
  submit: { role: "ops", from: "DRAFT", to: "SUBMITTED" },
  finalise: { role: "partnership", from: "SUBMITTED", to: "FINALISED" },
  sent: { role: "partnership", from: "FINALISED", to: "SENT" },
} as const;

export type ReportTransition = keyof typeof transitions;
const empty = z.strictObject({});

export async function advanceReport(
  user: AuthenticatedUser, snapshotId: string, action: ReportTransition,
  query: unknown, input: unknown, meta: AuditRequestMeta,
): Promise<ReportWorkflowDto> {
  const transition = transitions[action];
  assertHasRole(user, [transition.role]);
  const snapshot = await prisma.reportSnapshot.findUnique({
    where: { id: snapshotId },
    select: { projectId: true, periodStart: true, periodEnd: true },
  });
  if (!snapshot) throw new AuthorizationError("You do not have access to this report.");
  await assertProjectAccess(user, snapshot.projectId, [transition.role]);
  reportWorkflowParamsSchema.parse({ snapshotId });
  empty.parse(query);
  let sentToDonorAt: Date | null = null;
  if (action === "sent") {
    sentToDonorAt = new Date(markReportSentSchema.parse(input).sentToDonorAt);
    if (sentToDonorAt > new Date()) throw new ApiError(400, "invalid_input", "The sent date cannot be in the future.");
  } else {
    empty.parse(input);
  }
  const notifyDonorPortal = sentToDonorAt && readFeatureFlags(process.env).FEATURE_DONOR_PORTAL;
  let uploadedKey: string | undefined;
  try {
    const result = await prisma.$transaction(async (tx) => {
      await lockPeriod(tx, snapshot);
      const previous = await latestWorkflow(tx, snapshot);
      if (!previous || previous.id !== snapshotId || previous.status !== transition.from) {
        throw new ApiError(409, "conflict", "Open the latest report at the appropriate stage before continuing.");
      }

      const versionNo = await nextVersion(tx, snapshot);
      const generatedAt = new Date();
      let pdfBlobKey = previous.pdfBlobKey;
      if (action === "finalise") {
        const data = previous.dataJson as unknown as ReportData;
        const pdf = await renderReportPdf(data, {
          versionNo, generatedAt: generatedAt.toISOString(), generatedByName: user.name,
        }, await loadImages(data));
        pdfBlobKey = `reports/${snapshot.projectId}/${randomUUID()}.pdf`;
        uploadedKey = pdfBlobKey;
        await uploadBlob(pdfBlobKey, pdf, "application/pdf");
      }
      const dto = await writeVersion(tx, {
        ...snapshot, versionNo, status: transition.to, sentToDonorAt, draftedById: previous.draftedById,
        generatedById: user.id, generatedAt, templateVersion: previous.templateVersion, pdfBlobKey,
        dataJson: previous.dataJson as Prisma.InputJsonValue,
      }, previous, user, meta);
      if (sentToDonorAt) {
        const issue = await tx.reportIssue.create({
          data: { snapshotId: dto.id, issuedById: user.id, issuedAt: sentToDonorAt },
        });
        await writeAudit(tx, {
          actorId: user.id, entityType: "report_issue", entityId: issue.id, action: "issue",
          after: { projectId: snapshot.projectId, snapshotId: dto.id, sentToDonorAt: sentToDonorAt.toISOString() }, ...meta,
        });
      }
      return dto;
    }, { timeout: 30_000 });
    if (notifyDonorPortal) await reportIssued(snapshot.projectId, result.id);
    return result;
  } catch (error) {
    if (uploadedKey) await deleteBlob(uploadedKey).catch((cleanupError: unknown) => console.error("Could not remove report PDF:", cleanupError));
    handleVersionConflict(error);
  }
}
