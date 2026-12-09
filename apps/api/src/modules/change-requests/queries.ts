import type { ChangeRequest, DonorDecision, Prisma } from "@prisma/client";
import {
  changeRequestListQuerySchema,
  changeRequestStatusSchema,
  toDateOnly,
  type ChangeRequestDetailDto,
  type ChangeRequestDto,
  type ChangeRequestStatus,
  type DonorDecisionDto,
} from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { prisma } from "@/lib/db";
import { pageInfo, parsePage } from "@/lib/pagination";

export function toChangeRequest(row: ChangeRequest): ChangeRequestDto {
  return {
    ...row,
    amount: row.amount?.toFixed(2) ?? null,
    newDate: row.newDate ? toDateOnly(row.newDate) : null,
    createdAt: row.createdAt.toISOString(),
    forwardedAt: row.forwardedAt?.toISOString() ?? null,
  };
}

export function toDonorDecision(row: DonorDecision): DonorDecisionDto {
  return {
    ...row,
    decidedOn: toDateOnly(row.decidedOn),
    createdAt: row.createdAt.toISOString(),
  };
}

export async function assertRequestProjectExists(projectId: string): Promise<void> {
  if (!(await prisma.project.findUnique({ where: { id: projectId }, select: { id: true } }))) {
    throw new ApiError(404, "not_found", "Project not found.");
  }
}

export async function findChangeRequest(projectId: string, id: string): Promise<ChangeRequest> {
  const row = await prisma.changeRequest.findFirst({ where: { id, projectId } });
  if (!row) throw new ApiError(404, "not_found", "Change request not found.");
  return row;
}

export async function findDecision(subjectId: string) {
  return prisma.donorDecision.findUnique({
    where: { subjectType_subjectId: { subjectType: "CHANGE_REQUEST", subjectId } },
  });
}

export async function listChangeRequests(projectId: string, query: unknown) {
  const { type, status, ...paging } = changeRequestListQuerySchema.parse(query);
  const page = parsePage(paging);
  await assertRequestProjectExists(projectId);
  const where: Prisma.ChangeRequestWhereInput = {
    projectId,
    ...(type ? { type } : {}),
    ...(status ? { status } : {}),
  };
  const [rows, total] = await prisma.$transaction([
    prisma.changeRequest.findMany({
      where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: page.offset, take: page.limit,
    }),
    prisma.changeRequest.count({ where }),
  ], { isolationLevel: "RepeatableRead" });
  return { changeRequests: rows.map(toChangeRequest), page: pageInfo(page, total, rows.length) };
}

function auditJson(value: Prisma.JsonValue): Prisma.JsonObject | undefined {
  return value && typeof value === "object" && !Array.isArray(value) ? value : undefined;
}

type HistoryEntry = ChangeRequestDetailDto["history"][number] & { attachmentBlobKey: string | null };

export async function getChangeRequestDetail(projectId: string, id: string): Promise<ChangeRequestDetailDto & { history: HistoryEntry[] }> {
  const [row, decision, logs] = await prisma.$transaction(async (tx) => {
    const request = await tx.changeRequest.findFirst({ where: { id, projectId } });
    if (!request) throw new ApiError(404, "not_found", "Change request not found.");
    return Promise.all([
      request,
      tx.donorDecision.findUnique({
        where: { subjectType_subjectId: { subjectType: "CHANGE_REQUEST", subjectId: id } },
      }),
      tx.auditLog.findMany({
        where: { entityType: "change_request", entityId: id },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      }),
    ]);
  }, { isolationLevel: "RepeatableRead" });
  const history: HistoryEntry[] = [];
  let priorStatus: ChangeRequestStatus | null = null;
  for (const log of logs) {
    const after = auditJson(log.afterJson);
    const status = changeRequestStatusSchema.safeParse(after?.status);
    if (!status.success) continue;
    const from = changeRequestStatusSchema.safeParse(auditJson(log.beforeJson)?.status);
    const note = after?.note;
    const isDecision = log.action === "record_donor_decision";
    history.push({
      action: log.action,
      actorId: log.actorId,
      fromStatus: from.success ? from.data : priorStatus,
      toStatus: status.data,
      note: log.action === "create" ? row.reason : typeof note === "string" ? note : isDecision ? decision?.note ?? null : null,
      attachmentBlobKey: log.action === "create" ? row.attachmentBlobKey : isDecision ? decision?.evidenceBlobKey ?? null : null,
      createdAt: log.createdAt.toISOString(),
    });
    priorStatus = status.data;
  }
  return { ...toChangeRequest(row), donorDecision: decision && toDonorDecision(decision), history };
}
