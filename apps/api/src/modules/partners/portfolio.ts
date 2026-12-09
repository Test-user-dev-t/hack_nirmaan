import { Prisma } from "@prisma/client";
import {
  MANAGER_ROLES,
  toDateOnly,
  type FunderMoney,
  type FundOrigin,
  type FunderNextInstalment,
  type FunderNextReport,
  type FunderPortfolio,
  type FunderPortfolioRow,
} from "@nirman/shared";
import { prisma } from "@/lib/db";
import { assertHasRole, staffProjectFilter, withOrgWideRead, type AuthenticatedUser } from "@/lib/permissions";
import { loadMoneyTotals } from "@/modules/money/service";
import { toReportDueRows } from "@/modules/reports/dues";
import { today } from "@/modules/projects/today";
import { instalmentStatus, receivedByInstalment } from "./instalments";

const ZERO = new Prisma.Decimal(0);

/**
 * One row per funder: what they committed, what has arrived, what is still expected, and what is
 * owed to them next. Built for the partnership manager's morning view. Reads only; every figure
 * comes from the same records the grant and project screens use.
 */
export async function getFunderPortfolio(user: AuthenticatedUser | null | undefined): Promise<FunderPortfolio> {
  assertHasRole(user, withOrgWideRead(MANAGER_ROLES));
  const asOf = today();

  const partners = await prisma.partner.findMany({
    orderBy: { name: "asc" },
    select: {
      id: true,
      kind: true,
      name: true,
      grants: {
        select: {
          id: true,
          title: true,
          currency: true,
          fundOrigin: true,
          totalAmount: true,
          funding: { select: { projectId: true, amount: true, project: { select: { code: true, name: true } } } },
          instalments: { orderBy: [{ dueOn: "asc" }, { createdAt: "asc" }] },
        },
      },
    },
  });

  // Funder-level money is shared across the partnership team; project-level detail (names, spend,
  // report dues) only for projects the viewer belongs to. Admin sees all.
  const allProjectIds = [...new Set(partners.flatMap((p) => p.grants.flatMap((g) => g.funding.map((f) => f.projectId))))];
  const visible = new Set(
    user.role === "admin"
      ? allProjectIds
      : (await prisma.project.findMany({ where: { id: { in: allProjectIds }, ...staffProjectFilter(user) }, select: { id: true } })).map((p) => p.id)
  );
  const grantIds = partners.flatMap((p) => p.grants.map((g) => g.id));
  const instalmentIds = partners.flatMap((p) => p.grants.flatMap((g) => g.instalments.map((i) => i.id)));
  const projectIds = [...visible];

  const [receiptSums, instalmentReceived, dueRows, spent] = await Promise.all([
    prisma.fundReceipt.groupBy({ by: ["grantId"], where: { grantId: { in: grantIds } }, _sum: { amount: true } }),
    receivedByInstalment(instalmentIds),
    prisma.reportDue.findMany({
      where: { projectId: { in: projectIds }, cancelledAt: null },
      orderBy: { dueOn: "asc" },
      include: { reportKind: { select: { key: true, label: true } } },
    }),
    Promise.all(projectIds.map(async (id) => [id, (await loadMoneyTotals(id)).spent] as const)),
  ]);
  const receivedByGrant = new Map(receiptSums.map((row) => [row.grantId, row._sum.amount ?? ZERO]));
  const spentByProject = new Map(spent);
  const dues = await toReportDueRows(dueRows, asOf);

  const funders: FunderPortfolioRow[] = partners.map((partner) => {
    const money = new Map<string, { currency: string; fundOrigin: FundOrigin; committed: Prisma.Decimal; allocated: Prisma.Decimal; received: Prisma.Decimal; outstanding: Prisma.Decimal; overdue: Prisma.Decimal }>();
    const bucket = (currency: string, fundOrigin: FundOrigin) => {
      const key = `${currency}|${fundOrigin}`;
      const existing = money.get(key);
      if (existing) return existing;
      const fresh = { currency, fundOrigin, committed: ZERO, allocated: ZERO, received: ZERO, outstanding: ZERO, overdue: ZERO };
      money.set(key, fresh);
      return fresh;
    };

    let overdueInstalments = 0;
    let grantsWithoutSchedule = 0;
    let next: FunderNextInstalment | null = null;
    let nextDueTime = Infinity;
    const projects = new Map<string, { label: string }>();

    for (const grant of partner.grants) {
      const b = bucket(grant.currency, grant.fundOrigin);
      b.committed = b.committed.add(grant.totalAmount);
      b.allocated = grant.funding.reduce((sum, f) => sum.add(f.amount), b.allocated);
      b.received = b.received.add(receivedByGrant.get(grant.id) ?? ZERO);
      for (const f of grant.funding) {
        if (visible.has(f.projectId)) projects.set(f.projectId, { label: `${f.project.code} · ${f.project.name}` });
      }

      const live = grant.instalments.filter((i) => !i.cancelledAt);
      if (!live.length) grantsWithoutSchedule += 1;
      for (const row of live) {
        const got = instalmentReceived.get(row.id) ?? ZERO;
        const { status } = instalmentStatus({ amount: row.amount, received: got, dueOn: row.dueOn, cancelledAt: null, asOf });
        if (status === "received") continue;
        const outstanding = Prisma.Decimal.max(row.amount.sub(got), 0);
        b.outstanding = b.outstanding.add(outstanding);
        if (status === "overdue") {
          overdueInstalments += 1;
          b.overdue = b.overdue.add(outstanding);
        }
        // The soonest open instalment, overdue ones first because they sort earliest.
        if (row.dueOn.getTime() < nextDueTime) {
          nextDueTime = row.dueOn.getTime();
          next = {
            instalmentId: row.id,
            grantId: grant.id,
            grantTitle: grant.title,
            label: row.label,
            dueOn: toDateOnly(row.dueOn),
            outstanding: outstanding.toFixed(2),
            currency: grant.currency,
          };
        }
      }
    }

    const theirDues = dues.filter(
      (d) => projects.has(d.projectId) && (!d.grantId || partner.grants.some((g) => g.id === d.grantId))
    );
    const open = theirDues.filter((d) => d.status !== "met");
    const nextDue = open[0];
    const nextReport: FunderNextReport | null = nextDue
      ? {
          reportDueId: nextDue.id,
          projectId: nextDue.projectId,
          projectLabel: projects.get(nextDue.projectId)?.label ?? "Project",
          kind: nextDue.kind,
          kindLabel: nextDue.kindLabel,
          dueOn: nextDue.dueOn,
          status: nextDue.status,
        }
      : null;

    const currencies = [...money.entries()];
    const spentTotal = [...projects.keys()].reduce((sum, id) => sum.add(spentByProject.get(id) ?? ZERO), ZERO);
    const toMoney = ([, m]: (typeof currencies)[number]): FunderMoney => ({
      currency: m.currency,
      fundOrigin: m.fundOrigin,
      committed: m.committed.toFixed(2),
      allocatedToProjects: m.allocated.toFixed(2),
      received: m.received.toFixed(2),
      outstanding: m.outstanding.toFixed(2),
      overdue: m.overdue.toFixed(2),
    });

    return {
      partnerId: partner.id,
      kind: partner.kind,
      name: partner.name,
      grantCount: partner.grants.length,
      projectCount: projects.size,
      money: currencies.map(toMoney),
      spentOnFundedProjects: { currency: currencies[0]?.[1].currency ?? "INR", amount: spentTotal.toFixed(2) },
      grantsWithoutSchedule,
      overdueInstalments,
      nextInstalment: next,
      overdueReports: open.filter((d) => d.status === "overdue").length,
      nextReport,
    };
  });

  return { funders };
}
