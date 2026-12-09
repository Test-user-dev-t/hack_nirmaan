import type { Prisma } from "@prisma/client";

/** Write an audit row inside the same transaction as the change it records. */
export async function writeAudit(
  tx: Prisma.TransactionClient,
  entry: {
    actorId: string;
    entityType: "project" | "milestone" | "kpi" | "commitment_version" | "submission" | "review" | "comment" | "report_snapshot" | "partner" | "donor_grant" | "project_funding" | "fund_receipt" | "expense_entry" | "report_issue" | "project_member" | "partner_contact";
    entityId: string;
    action: "create" | "change_target" | "submit" | "correct" | "review" | "resolve" | "generate" | "change" | "issue";
    before?: Prisma.InputJsonObject;
    after: Prisma.InputJsonObject;
  }
): Promise<void> {
  const { before, after, ...rest } = entry;
  await tx.auditLog.create({
    data: { ...rest, beforeJson: before, afterJson: after },
  });
}
