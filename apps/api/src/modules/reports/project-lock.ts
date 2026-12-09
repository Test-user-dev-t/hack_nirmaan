import type { Prisma } from "@prisma/client";
import { ApiError } from "@/http/errors";

export async function lockReportProject(tx: Prisma.TransactionClient, projectId: string): Promise<void> {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "project" WHERE id = ${projectId} FOR UPDATE`;
  if (!rows.length) throw new ApiError(404, "not_found", "Project not found.");
}
