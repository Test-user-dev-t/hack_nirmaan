import { REVIEWER_ROLES, idSchema } from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { prisma } from "@/lib/db";
import { assertHasRole, staffProjectFilter, type AuthenticatedUser } from "@/lib/permissions";
import { countableSubmissions, type CountableSubmission } from "@/modules/progress/approved-data";

const valueKey = (value: { kpiId: string; siteId: string | null }) => JSON.stringify([value.kpiId, value.siteId]);

export function latestApprovedValues(submissions: readonly Pick<CountableSubmission, "kpiValues">[]) {
  const values = new Map<string, CountableSubmission["kpiValues"][number]["value"]>();
  for (const submission of submissions) {
    for (const row of submission.kpiValues) {
      const key = valueKey(row);
      if (!values.has(key)) values.set(key, row.value);
    }
  }
  return values;
}

type KpiValue = CountableSubmission["kpiValues"][number]["value"];

export function compareApprovedValue(value: KpiValue, previous: KpiValue | undefined) {
  const difference = previous === undefined ? null : value.sub(previous).toNumber();
  return {
    value: value.toString(),
    previous: previous?.toString() ?? null,
    difference,
    change: difference === null ? "new" : difference > 0 ? "up" : difference < 0 ? "down" : "same",
  };
}

export async function getReviewComparison(user: AuthenticatedUser | null | undefined, submissionId: string) {
  assertHasRole(user, REVIEWER_ROLES);
  const current = await prisma.submission.findFirst({
    where: { id: submissionId, project: staffProjectFilter(user) },
    select: {
      id: true, projectId: true, periodEnd: true,
      kpiValues: {
        select: {
          kpiId: true, siteId: true, value: true,
          kpi: { select: { name: true, unit: true, aggregation: true } },
          site: { select: { name: true } },
        },
        orderBy: [{ kpi: { name: "asc" } }, { site: { name: "asc" } }, { id: "asc" }],
      },
    },
  });
  if (!current) throw new ApiError(404, "not_found", "Update not found.");
  idSchema.parse(submissionId);
  const earlier = (await countableSubmissions(current.projectId, current.periodEnd)).filter((row) => row.id !== current.id);
  const approved = latestApprovedValues(earlier);
  return {
    compared: current.kpiValues.map((row) => ({
      kpiId: row.kpiId,
      siteId: row.siteId,
      kpiName: row.kpi.name,
      siteName: row.site?.name ?? null,
      unit: row.kpi.unit,
      aggregation: row.kpi.aggregation,
      ...compareApprovedValue(row.value, approved.get(valueKey(row))),
    })),
  };
}
