import type { Prisma } from "@prisma/client";
import type { AuditAction, AuditEntityType, AuditRequestMeta } from "@/lib/audit";
import type { AuthenticatedUser } from "@/lib/permissions";

type PipelineEntity = AuditEntityType | "opportunity" | "feasibility_round" | "proposal" | "proposal_version" |
  "donor_decision" | "report_cadence";

type AuditEntry = {
  entityType: PipelineEntity;
  entityId: string;
  action: AuditAction;
  after: Prisma.InputJsonObject;
  before?: Prisma.InputJsonObject;
};

export async function auditPipeline(
  tx: Prisma.TransactionClient,
  user: AuthenticatedUser,
  meta: AuditRequestMeta,
  ...entries: AuditEntry[]
): Promise<void> {
  await tx.auditLog.createMany({
    data: entries.map(({ before, after, ...entry }) => ({
      ...entry,
      ...meta,
      actorId: user.id,
      beforeJson: before,
      afterJson: after,
    })),
  });
}
