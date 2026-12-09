import type { Prisma } from "@prisma/client";
import type { Request } from "express";

export type AuditEntityType =
  | "project"
  | "milestone"
  | "kpi"
  | "commitment_version"
  | "submission"
  | "review"
  | "comment"
  | "report_snapshot"
  | "partner"
  | "donor_grant"
  | "project_funding"
  | "fund_receipt"
  | "expense_entry"
  | "report_issue"
  | "project_member"
  | "partner_contact"
  | "user"
  | "grant_instalment"
  | "report_due"
  | "program_template"
  | "expense_category"
  | "report_kind"
  | "site"
  | "activity"
  | "submission_check"
  | "expense_check"
  | "report_acknowledgement"
  | "report_message"
  | "spreadsheet_import"
  | "task"
  | "change_request"
  | "account_request";

export type AuditAction =
  | "create"
  | "acknowledge"
  | "change_target"
  | "submit"
  | "correct"
  | "review"
  | "resolve"
  | "generate"
  | "change"
  | "issue"
  | "disable"
  | "enable"
  | "revoke"
  | "remove"
  | "role_change"
  | "cancel"
  | "archive"
  | "restore"
  | "check"
  | "assign"
  | "update_plan"
  | "import_create"
  | "import_project_plan";

export interface AuditRequestMeta {
  ipAddress?: string;
  userAgent?: string;
}

/** Extract IP and user-agent metadata from an Express request for audit trails. */
export function auditMeta(req: Pick<Request, "ip" | "get"> | undefined): AuditRequestMeta {
  if (!req) return {};
  const userAgent = req.get("user-agent")?.slice(0, 500);
  return {
    ...(req.ip ? { ipAddress: req.ip } : {}),
    ...(userAgent ? { userAgent } : {}),
  };
}

/** Write an audit row inside the same transaction as the change it records. */
export async function writeAudit(
  tx: Prisma.TransactionClient,
  entry: {
    actorId: string;
    entityType: AuditEntityType;
    entityId: string;
    action: AuditAction;
    before?: Prisma.InputJsonObject;
    after: Prisma.InputJsonObject;
    ipAddress?: string;
    userAgent?: string;
  }
): Promise<void> {
  const { before, after, ...rest } = entry;
  await tx.auditLog.create({
    data: { ...rest, beforeJson: before, afterJson: after },
  });
}
