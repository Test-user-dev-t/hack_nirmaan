import {
  PORTFOLIO_VERTICALS,
  ROLES,
  computeLineItemRag,
  computeProjectRag,
  toDateOnly,
  type AuthenticatedUser,
  type PortfolioRagProject,
  type PortfolioRagQuery,
  type PortfolioRagResponse,
} from "@nirman/shared";
import { prisma } from "@/lib/db";
import { assertHasRole, staffProjectFilter } from "@/lib/permissions";
import { today as localDate } from "@/modules/projects/today";

const UNASSIGNED_VERTICAL = "Unassigned";
const verticalAliases: Record<(typeof PORTFOLIO_VERTICALS)[number], string[]> = {
  Education: ["Holistic Education", "Edu"],
  Health: ["Health & Wellbeing"],
  "DEI/HIC": ["Community Development", "DEIHIC"],
  "Disaster Relief": ["Disaster Relief & Rehabilitation", "DR"],
  Environment: ["Environment & Sustainability"],
  Skills: ["Economic Empowerment", "Skilling"],
};

const compareText = (a: string, b: string) => a.localeCompare(b, "en-IN");
const lookupKey = (value: string) => value.trim().toLowerCase();
const knownVerticals = new Map(PORTFOLIO_VERTICALS.flatMap(
  (vertical) => [vertical, ...verticalAliases[vertical]].map((name) => [lookupKey(name), vertical] as const)
));

function verticalLabel(name: string | undefined): string {
  return name ? knownVerticals.get(lookupKey(name)) ?? name.trim() : UNASSIGNED_VERTICAL;
}

function distinctLabels(values: string[]): string[] {
  return [...new Map(values.sort(compareText).map((value) => [lookupKey(value), value])).values()].sort(compareText);
}

function distinctDonors(values: PortfolioRagProject["donors"]): PortfolioRagProject["donors"] {
  return [...new Map(values.map((donor) => [donor.id, donor])).values()]
    .sort((a, b) => compareText(a.name, b.name) || compareText(a.id, b.id));
}

function verticalOrder(values: string[]): string[] {
  const extra = values.filter((value) => !PORTFOLIO_VERTICALS.some((vertical) => vertical === value));
  return [...PORTFOLIO_VERTICALS, ...distinctLabels(extra)];
}

export async function getPortfolioRag(
  user: AuthenticatedUser,
  filters: PortfolioRagQuery,
  today = localDate()
): Promise<PortfolioRagResponse> {
  assertHasRole(user, ROLES);
  const projects = await prisma.project.findMany({
    where: user.role === "partnership" ? {} : staffProjectFilter(user),
    orderBy: { code: "asc" },
    select: {
      id: true,
      code: true,
      name: true,
      programTemplate: { select: { name: true } },
      members: { where: { userId: user.id, role: { not: "VIEWER" } }, select: { id: true } },
      funding: { select: { grant: { select: { partner: { select: { id: true, name: true } } } } } },
      sites: { where: { archivedAt: null, district: { not: null } }, select: { district: true } },
      milestones: {
        orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
        select: {
          activities: {
            where: { archivedAt: null },
            orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
            select: {
              id: true,
              title: true,
              startDate: true,
              dueDate: true,
              createdAt: true,
              site: { select: { name: true } },
              statusEntries: {
                orderBy: [{ submission: { submittedAt: "desc" } }, { submissionId: "desc" }],
                take: 1,
                select: { state: true, submission: { select: { submittedAt: true } } },
              },
            },
          },
        },
      },
    },
  });

  const matchingVertical = filters.vertical ? verticalLabel(filters.vertical) : undefined;
  const donorKey = filters.donor ? lookupKey(filters.donor) : undefined;
  const districtKey = filters.district ? lookupKey(filters.district) : undefined;
  const options: PortfolioRagResponse["filters"] = { verticals: [], donors: [], districts: [] };
  const rows: PortfolioRagProject[] = [];
  for (const project of projects) {
    const vertical = verticalLabel(project.programTemplate?.name);
    const donors = distinctDonors(project.funding.map(({ grant }) => grant.partner));
    const districts = distinctLabels(project.sites.flatMap(({ district }) => district?.trim() || []));
    options.verticals.push(vertical);
    options.donors.push(...donors);
    options.districts.push(...districts);
    if (matchingVertical && lookupKey(vertical) !== lookupKey(matchingVertical)) continue;
    if (donorKey && !donors.some((donor) => donor.id === filters.donor || lookupKey(donor.name) === donorKey)) continue;
    if (districtKey && !districts.some((district) => lookupKey(district) === districtKey)) continue;

    const statuses: PortfolioRagProject["status"][] = [];
    const attention: PortfolioRagProject["attention"] = [];
    for (const { activities } of project.milestones) {
      for (const item of activities) {
        const update = item.statusEntries[0];
        const { status, reasons } = computeLineItemRag({
          today,
          startDate: item.startDate,
          endDate: item.dueDate,
          state: update?.state ?? null,
          createdDate: localDate(item.createdAt),
          latestUpdateDate: update ? localDate(update.submission.submittedAt) : null,
        });
        statuses.push(status);
        if (status === "RED" || status === "AMBER") {
          attention.push({ id: item.id, title: item.title, site: item.site?.name ?? null, status, reasons });
        }
      }
    }
    rows.push({
      id: project.id,
      code: project.code,
      name: project.name,
      vertical,
      donors,
      districts,
      status: computeProjectRag(statuses),
      canOpenProject: user.role === "admin" || project.members.length > 0,
      attention,
    });
  }
  const availableVerticals = verticalOrder(options.verticals);
  const countsByVertical = new Map(
    availableVerticals
      .filter((vertical) => !matchingVertical || lookupKey(vertical) === lookupKey(matchingVertical))
      .map((vertical) => [lookupKey(vertical), { vertical, counts: { RED: 0, AMBER: 0, GREEN: 0, COMPLETED: 0, UNKNOWN: 0 } }])
  );
  for (const row of rows) {
    const group = countsByVertical.get(lookupKey(row.vertical));
    if (group) group.counts[row.status] += 1;
  }

  return {
    asOf: toDateOnly(today),
    verticals: [...countsByVertical.values()],
    projects: rows,
    filters: {
      verticals: availableVerticals,
      donors: distinctDonors(options.donors),
      districts: distinctLabels(options.districts),
    },
  };
}
