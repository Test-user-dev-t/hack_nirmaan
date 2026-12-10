import { Prisma } from "@prisma/client";
import {
  PROGRAM_VIEW_ROLES,
  idSchema,
  toDateOnly,
  type ProgramRollup,
  type ProgramRollupFunder,
  type ProgramRollupKpi,
  type KpiType,
} from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { prisma } from "@/lib/db";
import { assertHasRole, staffProjectFilter, type AuthenticatedUser } from "@/lib/permissions";
import { loadMoneyTotals } from "@/modules/money/service";
import { loadApprovedProgress } from "@/modules/progress/approved-data";
import { detailInclude, toSummary } from "./service";

type TypedRollupKpi = ProgramRollupKpi & { type: KpiType };
type TypedProgramRollup = Omit<ProgramRollup, "kpis"> & { kpis: TypedRollupKpi[] };

export function rollupKpiKey(kpi: Pick<TypedRollupKpi, "name" | "unit" | "aggregation" | "type">) {
  return JSON.stringify([kpi.type, kpi.name.toLowerCase(), kpi.unit.toLowerCase(), kpi.aggregation]);
}

const ZERO = new Prisma.Decimal(0);

/**
 * One programme across all its projects: where it runs, what has been achieved, who funds it and
 * what has been spent. KPIs with the same type, name, unit and aggregation are added together; KPIs that differ are
 * never combined. Only approved progress counts. Read only.
 */
export async function getProgramRollup(
  user: AuthenticatedUser | null | undefined,
  programId: string
): Promise<TypedProgramRollup> {
  assertHasRole(user, PROGRAM_VIEW_ROLES);
  const id = idSchema.parse(programId);
  const program = await prisma.programTemplate.findUnique({ where: { id }, include: detailInclude });
  if (!program) throw new ApiError(404, "not_found", "Programme not found.");

  const projects = await prisma.project.findMany({
    // Admin sees every project of the programme; others only the projects they are a member of.
    where: { programTemplateId: id, ...staffProjectFilter(user) },
    orderBy: { code: "asc" },
    include: {
      sites: { where: { archivedAt: null }, select: { state: true } },
      kpis: { include: { commitments: { orderBy: { version: "desc" }, take: 1 } } },
      funding: {
        include: { grant: { select: { id: true, currency: true, fundOrigin: true, partner: { select: { id: true, name: true, kind: true } } } } },
      },
    },
  });
  const projectIds = projects.map((p) => p.id);

  const [receipts, progress, totals] = await Promise.all([
    prisma.fundReceipt.groupBy({ by: ["projectId", "grantId"], where: { projectId: { in: projectIds } }, _sum: { amount: true } }),
    Promise.all(projects.map(async (p) => [p.id, await loadApprovedProgress(p.id)] as const)),
    Promise.all(projects.map(async (p) => [p.id, await loadMoneyTotals(p.id)] as const)),
  ]);
  const progressByProject = new Map(progress);
  const receivedFor = (projectId: string, grantId: string) =>
    receipts.find((row) => row.projectId === projectId && row.grantId === grantId)?._sum.amount ?? ZERO;

  const kpiRows = new Map<string, TypedRollupKpi & { achievedSum: Prisma.Decimal; targetSum: Prisma.Decimal }>();
  const funderRows = new Map<string, ProgramRollupFunder & { allocatedSum: Prisma.Decimal; receivedSum: Prisma.Decimal }>();
  const moneyRows = new Map<string, { allocated: Prisma.Decimal; received: Prisma.Decimal; spent: Prisma.Decimal }>();
  const allStates = new Set<string>();
  let siteCount = 0;

  for (const project of projects) {
    siteCount += project.sites.length;
    for (const site of project.sites) if (site.state) allStates.add(site.state);

    const achieved = progressByProject.get(project.id)?.achieved ?? new Map<string, Prisma.Decimal>();
    for (const kpi of project.kpis) {
      const key = rollupKpiKey(kpi);
      const row = kpiRows.get(key) ?? {
        name: kpi.name,
        type: kpi.type,
        unit: kpi.unit,
        aggregation: kpi.aggregation,
        achieved: "0",
        target: "0",
        projectCount: 0,
        achievedSum: ZERO,
        targetSum: ZERO,
      };
      row.achievedSum = row.achievedSum.add(achieved.get(kpi.id) ?? ZERO);
      row.targetSum = row.targetSum.add(kpi.commitments[0]?.targetValue ?? ZERO);
      row.projectCount += 1;
      kpiRows.set(key, row);
    }

    const projectTotals = totals.find(([projectId]) => projectId === project.id)?.[1];
    const currency = projectTotals?.currency ?? "INR";
    const money = moneyRows.get(currency) ?? { allocated: ZERO, received: ZERO, spent: ZERO };
    money.spent = money.spent.add(projectTotals?.spent ?? ZERO);
    for (const funding of project.funding) {
      const received = receivedFor(project.id, funding.grantId);
      money.allocated = money.allocated.add(funding.amount);
      money.received = money.received.add(received);
      const key = `${funding.grant.partner.id}|${funding.grant.fundOrigin}|${funding.grant.currency}`;
      const funder = funderRows.get(key) ?? {
        partnerId: funding.grant.partner.id,
        name: funding.grant.partner.name,
        kind: funding.grant.partner.kind,
        fundOrigin: funding.grant.fundOrigin,
        currency: funding.grant.currency,
        allocated: "0",
        received: "0",
        allocatedSum: ZERO,
        receivedSum: ZERO,
      };
      funder.allocatedSum = funder.allocatedSum.add(funding.amount);
      funder.receivedSum = funder.receivedSum.add(received);
      funderRows.set(key, funder);
    }
    moneyRows.set(currency, money);
  }

  return {
    program: toSummary(program),
    projects: projects.map((p) => ({
      id: p.id,
      code: p.code,
      name: p.name,
      status: p.status,
      startDate: toDateOnly(p.startDate),
      endDate: toDateOnly(p.endDate),
      siteCount: p.sites.length,
      states: [...new Set(p.sites.flatMap((s) => (s.state ? [s.state] : [])))].sort(),
    })),
    states: [...allStates].sort(),
    siteCount,
    kpis: [...kpiRows.values()]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(({ achievedSum, targetSum, ...row }) => ({ ...row, achieved: achievedSum.toString(), target: targetSum.toString() })),
    funders: [...funderRows.values()]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(({ allocatedSum, receivedSum, ...row }) => ({ ...row, allocated: allocatedSum.toFixed(2), received: receivedSum.toFixed(2) })),
    money: [...moneyRows.entries()].map(([currency, m]) => ({
      currency,
      allocated: m.allocated.toFixed(2),
      received: m.received.toFixed(2),
      spent: m.spent.toFixed(2),
    })),
  };
}
