import { REPORT_ROLES, idSchema, toDateOnly } from "@nirman/shared";
import { prisma } from "@/lib/db";
import { assertHasRole, staffProjectFilter, type AuthenticatedUser } from "@/lib/permissions";
import { reversedReceiptId } from "@/modules/money/encoding";
import { funderProjects, listReportWork } from "@/modules/reports/worklist";
import { listGrantInstalments } from "./instalments";
import { getPartner } from "./service";

export async function getFunderTimeline(user: AuthenticatedUser | null | undefined, input: string) {
  assertHasRole(user, REPORT_ROLES);
  const partnerId = idSchema.parse(input);
  const partner = await getPartner(user, partnerId);
  const project = { ...staffProjectFilter(user), ...funderProjects(partner.id) };
  const [schedules, receipts, work, issues, lastMessages] = await Promise.all([
    Promise.all(partner.grants.map((grant) => listGrantInstalments(user, grant.id))),
    prisma.fundReceipt.findMany({
      where: { grant: { partnerId }, project, instalmentId: { not: null } },
      select: { id: true, grantId: true, instalmentId: true, receivedOn: true, amount: true, reference: true },
    }),
    listReportWork(user, partner.id),
    prisma.reportIssue.findMany({
      where: { snapshot: { project } },
      orderBy: { issuedAt: "desc" },
      select: {
        issuedAt: true,
        snapshot: {
          select: {
            id: true, projectId: true, periodStart: true, periodEnd: true, versionNo: true,
            project: { select: { name: true } },
          },
        },
      },
    }),
    prisma.reportMessage.findMany({
      where: { partnerId, snapshot: { issue: { isNot: null }, project } },
      distinct: ["snapshotId"],
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { id: true, fromFunder: true, createdAt: true, snapshotId: true },
    }),
  ]);
  const reversed = new Set(receipts.filter((receipt) => receipt.amount.lt(0)).map((receipt) => reversedReceiptId(receipt.reference)));
  const paid = receipts.filter((receipt) => receipt.amount.gt(0) && !reversed.has(receipt.id));
  const waiting = new Map(lastMessages.filter((message) => message.fromFunder).map((message) => [message.snapshotId, message.createdAt]));
  return {
    asOf: work.asOf,
    dues: work.dues,
    instalments: schedules.flatMap(({ grantTitle, currency, instalments }) =>
      instalments.filter((row) => row.status !== "cancelled").map((row) => ({ ...row, grantTitle, currency }))
    ),
    receipts: paid.map((receipt) => ({
      id: receipt.id, instalmentId: receipt.instalmentId, receivedOn: toDateOnly(receipt.receivedOn), amount: receipt.amount.toFixed(2),
    })),
    issued: issues.map(({ issuedAt, snapshot }) => ({
      id: snapshot.id,
      projectId: snapshot.projectId,
      projectName: snapshot.project.name,
      periodStart: toDateOnly(snapshot.periodStart),
      periodEnd: toDateOnly(snapshot.periodEnd),
      versionNo: snapshot.versionNo,
      issuedAt: issuedAt.toISOString(),
      waitingSince: waiting.get(snapshot.id)?.toISOString() ?? null,
    })),
  };
}
