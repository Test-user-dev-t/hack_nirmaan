import type { z } from "zod";
import type { Prisma } from "@prisma/client";
import {
  ADMIN_ROLES,
  auditQuerySchema,
  parseRole,
  type AuditLogResponse,
} from "@nirman/shared";
import { prisma } from "@/lib/db";
import { assertHasRole, type AuthenticatedUser } from "@/lib/permissions";
import { csvRow } from "./csv";

const ONE_DAY_MS = 86_400_000;
const validRange = ({ from, to }: { from?: Date; to?: Date }) => !from || !to || from <= to;
const listQuery = auditQuerySchema.refine(validRange, { path: ["to"], message: "End date must be on or after start date." });
export const auditExportQuery = auditQuerySchema.omit({ cursor: true, limit: true })
  .refine(validRange, { path: ["to"], message: "End date must be on or after start date." });

/** List immutable audit log entries with cursor pagination and filters. Admin only. */
export async function listAuditLogs(
  user: AuthenticatedUser | null | undefined,
  queryInput: unknown
): Promise<AuditLogResponse> {
  assertHasRole(user, ADMIN_ROLES);
  return readAuditPage(listQuery.parse(queryInput));
}

async function readAuditPage(query: z.output<typeof auditQuerySchema>): Promise<AuditLogResponse> {
  const createdAtFilter: Prisma.DateTimeFilter | undefined =
    query.from || query.to
      ? {
          ...(query.from ? { gte: query.from } : {}),
          ...(query.to ? { lt: new Date(query.to.getTime() + ONE_DAY_MS) } : {}),
        }
      : undefined;

  const where: Prisma.AuditLogWhereInput = {
    ...(query.entityType ? { entityType: query.entityType } : {}),
    ...(query.entityId ? { entityId: query.entityId } : {}),
    ...(query.actorId ? { actorId: query.actorId } : {}),
    ...(query.action ? { action: query.action } : {}),
    ...(createdAtFilter ? { createdAt: createdAtFilter } : {}),
  };

  const rows = await prisma.auditLog.findMany({
    where,
    take: query.limit + 1,
    ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      actorId: true,
      entityType: true,
      entityId: true,
      action: true,
      beforeJson: true,
      afterJson: true,
      ipAddress: true,
      userAgent: true,
      createdAt: true,
      actor: { select: { name: true, email: true, role: true } },
    },
  });

  const hasMore = rows.length > query.limit;
  const page = hasMore ? rows.slice(0, query.limit) : rows;
  const nextCursor = hasMore ? page[page.length - 1]?.id ?? null : null;

  return {
    entries: page.map((row) => ({
      id: row.id,
      actorId: row.actorId,
      actorName: row.actor?.name ?? null,
      actorEmail: row.actor?.email ?? null,
      actorRole: row.actor ? parseRole(row.actor.role) : null,
      entityType: row.entityType,
      entityId: row.entityId,
      action: row.action,
      beforeJson: row.beforeJson,
      afterJson: row.afterJson,
      ipAddress: row.ipAddress,
      userAgent: row.userAgent,
      createdAt: row.createdAt.toISOString(),
    })),
    nextCursor,
  };
}


export async function* exportAuditRows(filters: z.output<typeof auditExportQuery>): AsyncGenerator<string> {
  yield csvRow(["Time (UTC)", "Actor", "Actor email", "Actor role", "Entity type", "Entity ID", "Action", "Before", "After"]);
  let cursor: string | undefined;
  do {
    const page = await readAuditPage({ ...filters, limit: 100, cursor });
    for (const entry of page.entries) {
      yield csvRow([
        entry.createdAt, entry.actorName ?? "System", entry.actorEmail ?? "", entry.actorRole ?? "",
        entry.entityType, entry.entityId, entry.action,
        JSON.stringify(entry.beforeJson) ?? "", JSON.stringify(entry.afterJson) ?? "",
      ]);
    }
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
}
