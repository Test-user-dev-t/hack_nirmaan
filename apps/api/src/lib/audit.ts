import type { Prisma } from "@prisma/client";

/** Write an audit row inside the same transaction as the change it records. */
export async function writeAudit(
  tx: Prisma.TransactionClient,
  entry: {
    actorId: string;
    entityType: "project" | "milestone" | "activity" | "site" | "kpi" | "commitment_version" | "submission" | "review" | "comment" | "report_snapshot" | "partner" | "donor_grant" | "project_funding" | "fund_receipt" | "expense_entry" | "spreadsheet_import" | "opportunity" | "feasibility_round" | "interaction" | "change_request" | "escalation";
    entityId: string;
    action: "create" | "change_target" | "submit" | "correct" | "review" | "resolve" | "generate" | "change" | "update_plan" | "import_create" | "import_project_plan";
    before?: Prisma.InputJsonObject;
    after: Prisma.InputJsonObject;
  }
): Promise<void> {
  const { before, after, ...rest } = entry;
  await tx.auditLog.create({
    data: { ...rest, beforeJson: before, afterJson: after },
  });
}
