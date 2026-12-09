import { createHash } from "node:crypto";
import type { Activity, Partner, Prisma } from "@prisma/client";
import type { AuthenticatedUser, WorkbookLineItemRow, WorkbookPerson, WorkbookPreview, WorkbookProjectRow } from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { personKey } from "../../../prisma/seed-excel/parse";
import { readTrackerWorkbook, workbookNameKey } from "./tracker-workbook";

type ProjectIdentity = Pick<WorkbookProjectRow, "donor" | "project" | "site">;
export type WorkbookStaff = { id: string; name: string; role: string };

export function workbookKey(...values: string[]): string {
  return createHash("sha256").update(JSON.stringify(values)).digest("hex");
}

function projectKey(row: ProjectIdentity): string {
  return workbookKey(...[row.donor, row.project, row.site].map(workbookNameKey));
}

const projectSelect = (actor: AuthenticatedUser) => ({
  id: true, code: true, name: true, status: true, vertical: true, mouDuration: true, workbookDetails: true,
  workbookKey: true, startDate: true, endDate: true,
  funding: { select: { grant: { select: { partner: { select: { name: true } } } } } },
  members: { where: { userId: actor.id, siteId: null, role: { not: "VIEWER" as const } }, select: { id: true } },
  sites: { where: { archivedAt: null }, select: { id: true, name: true, district: true, state: true } },
} satisfies Prisma.ProjectSelect);

export type ExistingWorkbookProject = Prisma.ProjectGetPayload<{ select: ReturnType<typeof projectSelect> }>;

export interface PlannedProject {
  key: string;
  row: WorkbookProjectRow;
  existing?: ExistingWorkbookProject;
  partner?: Partner;
  members: WorkbookStaff[];
}

export interface PlannedLineItem {
  row: WorkbookLineItemRow;
  project: PlannedProject;
  existing?: Activity;
  owner?: WorkbookStaff;
}

function groupBy<T>(items: T[], keyFor: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = keyFor(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}

function findPerson(
  index: Map<string, WorkbookStaff[]>, person: WorkbookPerson,
): WorkbookStaff | undefined {
  const people = index.get(personKey(person.name));
  if (people?.length === 1) return people[0];
}

function resolvePeople(
  row: WorkbookProjectRow | WorkbookLineItemRow,
  staff: Map<string, WorkbookStaff[]>,
  unmatched: WorkbookPreview["unmatchedPeople"],
) {
  return row.people.flatMap((person) => {
    const match = findPerson(staff, person);
    if (!match) {
      unmatched.push({ sheet: row.sheet, row: row.row, field: person.field, name: person.name });
      return [];
    }
    person.matchedName = match.name;
    return [{ field: person.field, match }];
  });
}

function matchesLegacy(existing: ExistingWorkbookProject, row: WorkbookProjectRow): boolean {
  return !existing.workbookKey
    && workbookNameKey(existing.name) === workbookNameKey(row.project)
    && existing.funding.some(({ grant }) => workbookNameKey(grant.partner.name) === workbookNameKey(row.donor))
    && (row.site ? existing.sites.some((site) => workbookNameKey(site.name) === workbookNameKey(row.site)) : !existing.sites.length);
}

function rowError(row: WorkbookProjectRow | WorkbookLineItemRow, field: string, message: string) {
  row.problems.push({ field, message, severity: "error" });
}

export async function inspectTrackerWorkbook(
  db: Prisma.TransactionClient, actor: AuthenticatedUser, workbook: Awaited<ReturnType<typeof readTrackerWorkbook>>,
) {
  const { projects, lineItems } = workbook;
  const identities = projects.filter((row) => row.donor && row.project);
  const donorNames = new Map(identities.map(({ donor }) => [workbookNameKey(donor), donor]));
  const projectNames = [...new Set(identities.map(({ project }) => project))];
  const [partners, existingProjects, staff] = await Promise.all([
    db.partner.findMany({ where: { name: { in: [...donorNames.values()], mode: "insensitive" } } }),
    db.project.findMany({
      where: { OR: [
        { workbookKey: { in: identities.map(projectKey) } },
        { workbookKey: null, name: { in: projectNames, mode: "insensitive" } },
      ] },
      select: projectSelect(actor),
    }),
    db.user.findMany({
      where: { role: { in: ["partnership", "ops"] }, disabledAt: null },
      select: { id: true, name: true, role: true },
    }),
  ]);

  const partnersByName = groupBy(partners, (partner) => workbookNameKey(partner.name));
  const keyedProjects = groupBy(existingProjects.filter((project) => project.workbookKey), (project) => project.workbookKey!);
  const legacyProjects = groupBy(existingProjects.filter((project) => !project.workbookKey), (project) => workbookNameKey(project.name));
  const staffByName = groupBy(staff, (user) => personKey(user.name));
  const unmatchedPeople: WorkbookPreview["unmatchedPeople"] = [];
  const plans = new Map<string, PlannedProject>();
  for (const row of projects) {
    const people = resolvePeople(row, staffByName, unmatchedPeople);
    if (!row.donor || !row.project) continue;
    const key = projectKey(row);
    const matches = [
      ...(keyedProjects.get(key) ?? []),
      ...(legacyProjects.get(workbookNameKey(row.project)) ?? []).filter((project) => matchesLegacy(project, row)),
    ];
    if (matches.some((project) => !project.members.length)) {
      throw new ApiError(403, "forbidden", "The workbook includes an existing project outside your access.");
    }
    if (plans.has(key)) {
      rowError(row, "Project", "Keep one dashboard row per donor, project and site.");
      continue;
    }
    if (matches.length > 1 || (!matches[0]?.workbookKey && (matches[0]?.sites.length ?? 0) > 1)) {
      rowError(row, "Project", "This row matches more than one project or an existing multi-site project. Resolve the match before importing.");
    }
    const donorMatches = partnersByName.get(workbookNameKey(row.donor)) ?? [];
    if (!matches.length && donorMatches.length > 1) rowError(row, "Donor", "Several existing donors use this name. Resolve the duplicate donor before importing.");
    const members = people.filter(({ field }) => field === "Project lead" || field === "Partnership manager").map(({ match }) => match);
    plans.set(key, { key, row, members, existing: matches[0], partner: donorMatches[0] });
  }

  const projectIds = [...new Set([...plans.values()].flatMap(({ existing }) => existing ? [existing.id] : []))];
  const [activities, members] = await Promise.all([
    db.activity.findMany({ where: { milestone: { projectId: { in: projectIds } } }, include: { milestone: { select: { projectId: true } } } }),
    db.projectMember.findMany({
      where: { projectId: { in: projectIds }, siteId: null, role: { not: "VIEWER" }, user: { disabledAt: null } },
      select: { projectId: true, userId: true },
    }),
  ]);
  const activitiesByProject = groupBy(activities, (activity) => activity.milestone.projectId);
  const membersByProject = groupBy(members, (member) => member.projectId);
  const projectByName = groupBy([...plans.values()], ({ row }) => projectKey({ ...row, site: "" }));
  const titles = new Set<string>();
  const plannedLineItems: PlannedLineItem[] = [];
  for (const row of lineItems) {
    const people = resolvePeople(row, staffByName, unmatchedPeople);
    const candidates = projectByName.get(projectKey({ ...row, site: "" })) ?? [];
    const project = plans.get(projectKey(row)) ?? (!row.site && candidates.length === 1 ? candidates[0] : undefined);
    if (!project || row.vertical !== project.row.vertical) {
      rowError(row, "Project", "Match this donor, project and site to a dashboard row in the same vertical.");
      continue;
    }
    row.site = project.row.site;
    if (!row.title) continue;
    const titleKey = workbookNameKey(row.title);
    const plannedKey = workbookKey(project.key, titleKey);
    if (titles.has(plannedKey)) {
      rowError(row, "Line item", "Use a unique line item title for each project and site.");
      continue;
    }
    titles.add(plannedKey);
    const existing = project.existing;
    const siteId = existing?.sites.find((site) => workbookNameKey(site.name) === workbookNameKey(row.site))?.id ?? null;
    const activityKey = existing ? workbookKey(existing.id, titleKey) : null;
    const existingActivities = existing ? activitiesByProject.get(existing.id) ?? [] : [];
    const activityMatches = existingActivities.filter((activity) =>
      (activity.workbookKey && activity.workbookKey === activityKey)
      || (!activity.workbookKey && activity.siteId === siteId && workbookNameKey(activity.title) === titleKey),
    );
    if (activityMatches.length > 1 || activityMatches[0]?.archivedAt) {
      rowError(row, "Line item", "Resolve the matching duplicate or archived line item before importing.");
    }
    const leads = people.filter(({ field }) => field === "Project lead").map(({ match }) => match);
    const owner = (leads.length ? leads : project.members.filter(({ role }) => role === "ops")).find(({ id }) =>
      existing ? membersByProject.get(existing.id)?.some((member) => member.userId === id) : project.members.some((member) => member.id === id),
    );
    if (leads.length && !owner) {
      row.problems.push({ field: "Project lead", severity: "warning", message: "The matched lead needs project access before they can own this line item." });
    }
    plannedLineItems.push({ row, project, existing: activityMatches[0], owner });
  }

  const problems = [...projects, ...lineItems].flatMap((row) => row.problems);
  const preview: WorkbookPreview = {
    donors: [...donorNames.values()],
    projects, lineItems, unmatchedPeople,
    monthUpdateCount: lineItems.reduce((sum, row) => sum + row.monthUpdates.length, 0),
    errorCount: problems.filter(({ severity }) => severity === "error").length,
    warningCount: problems.filter(({ severity }) => severity === "warning").length,
  };
  return { preview, projects: [...plans.values()], lineItems: plannedLineItems };
}
