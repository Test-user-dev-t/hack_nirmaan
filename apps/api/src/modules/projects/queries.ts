import { toDateOnly, MANAGER_ROLES, ROLES } from "@nirman/shared";
import type { CreateProjectOptions, ProjectDetail, ProjectListFilters, ProjectListItem, ProjectListResponse } from "@nirman/shared";
import type { CommitmentVersion, Prisma } from "@prisma/client";
import { pageOf, plainSearch, type PageRequest } from "@/lib/pagination";
import {
  assertHasRole,
  assertProjectAccess,
  staffProjectFilter,
  type AuthenticatedUser,
} from "@/lib/permissions";
import { prisma } from "@/lib/db";
import { emptyHealthCounts, healthSeverity } from "@/modules/dashboard/health";
import { loadPortfolioProjects, portfolioProjectHealth } from "@/modules/dashboard/service";
import { parseRole } from "@nirman/shared";
import { computeMilestoneStatus, nextMilestoneDate } from "./status";
import { today } from "./today";
import { idSchema } from "@nirman/shared";

function uniqueNames(funding: { grant: { partner: { name: string } } }[]): string[] {
  return [...new Set(funding.map((row) => row.grant.partner.name))];
}

function toCommitment(row: CommitmentVersion & { changedBy: { name: string } }) {
  return {
    id: row.id,
    version: row.version,
    targetValue: row.targetValue.toString(),
    deadline: toDateOnly(row.deadline),
    reason: row.reason,
    createdAt: row.createdAt.toISOString(),
    changedByName: row.changedBy.name,
  };
}

/** Admins see every project; everyone else only projects they are a member of. */
function projectListWhere(user: AuthenticatedUser, { q, programId, status }: ProjectListFilters): Prisma.ProjectWhereInput {
  const search = q ? { contains: plainSearch(q), mode: "insensitive" as const } : undefined;
  return {
    ...staffProjectFilter(user),
    programTemplateId: programId || undefined,
    status: status || undefined,
    OR: search ? [{ name: search }, { code: search }] : undefined,
  };
}

/** How many projects the caller can see (matching the search text, if any). */
export async function countProjects(user: AuthenticatedUser | null | undefined, q?: string): Promise<number> {
  assertHasRole(user, ROLES);
  return prisma.project.count({ where: projectListWhere(user, { q }) });
}

async function projectListItems(user: AuthenticatedUser, filters: ProjectListFilters, currentDate: Date): Promise<ProjectListItem[]> {
  const projects = await loadPortfolioProjects(projectListWhere(user, filters), currentDate);
  return projects.map((project) => {
    const next = nextMilestoneDate(
      project.milestones.map((milestone) => milestone.targetDate),
      currentDate
    );
    return {
      id: project.id,
      code: project.code,
      name: project.name,
      status: project.status,
      health: portfolioProjectHealth(project, currentDate).health.status,
      programme: project.programTemplate,
      partners: uniqueNames(project.funding),
      nextMilestoneDate: next ? toDateOnly(next) : null,
    };
  });
}

export async function listProjects(
  user: AuthenticatedUser | null | undefined,
  currentDate: Date = today(),
  page?: PageRequest
): Promise<ProjectListItem[]> {
  assertHasRole(user, ROLES);
  const projects = await projectListItems(user, { q: page?.q }, currentDate);
  return page ? pageOf(projects, page).items : projects;
}

export async function getProjectsPage(
  user: AuthenticatedUser | null | undefined,
  page: PageRequest,
  filters: ProjectListFilters,
  currentDate: Date = today()
): Promise<ProjectListResponse> {
  assertHasRole(user, ROLES);
  const [rows, programmes] = await Promise.all([
    projectListItems(user, { ...filters, q: page.q }, currentDate),
    prisma.programTemplate.findMany({
      where: { projects: { some: staffProjectFilter(user) } },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      select: { id: true, name: true },
    }),
  ]);

  // Facets show what each health chip would return, even when one is selected.
  const healthCounts = emptyHealthCounts();
  for (const row of rows) healthCounts[row.health] += 1;
  const matching = filters.health ? rows.filter((row) => row.health === filters.health) : rows;
  // The source order is by code (unique) then ID. Stable sorts preserve it for ties.
  if (filters.sort === "name") matching.sort((a, b) => a.name.localeCompare(b.name));
  if (filters.sort === "health") matching.sort((a, b) => healthSeverity(a.health) - healthSeverity(b.health));
  const result = pageOf(matching, page);
  return { projects: result.items, page: result.page, healthCounts, programmes };
}

/** Full project view. Rejects users outside the project; returns null if it does not exist. */
export async function getProjectDetail(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  currentDate: Date = today()
): Promise<ProjectDetail | null> {
  await assertProjectAccess(user, projectId, ROLES);
  const id = idSchema.safeParse(projectId);
  if (!id.success) return null;

  const project = await prisma.project.findUnique({
    where: { id: id.data },
    include: {
      programTemplate: { select: { name: true } },
      funding: {
        orderBy: { createdAt: "asc" },
        include: { grant: { include: { partner: true } } },
      },
      members: {
        orderBy: { user: { name: "asc" } },
        include: { user: { select: { name: true, email: true } } },
      },
      milestones: { orderBy: [{ targetDate: "asc" }, { sortOrder: "asc" }] },
      kpis: {
        orderBy: { name: "asc" },
        include: {
          milestone: { select: { title: true } },
          commitments: {
            orderBy: { version: "desc" },
            include: { changedBy: { select: { name: true } } },
          },
        },
      },
    },
  });
  if (!project) return null;

  return {
    id: project.id,
    code: project.code,
    name: project.name,
    description: project.description,
    status: project.status,
    startDate: toDateOnly(project.startDate),
    endDate: toDateOnly(project.endDate),
    siteLabel: project.siteLabel,
    programName: project.programTemplate?.name ?? null,
    partners: uniqueNames(project.funding),
    funding: project.funding.map((row) => ({
      grantId: row.grantId,
      partnerName: row.grant.partner.name,
      grantTitle: row.grant.title,
      currency: row.grant.currency,
      amount: row.amount.toString(),
    })),
    members: project.members.map((member) => ({
      id: member.id,
      name: member.user.name,
      email: member.user.email,
      role: member.role,
    })),
    milestones: project.milestones.map((milestone) => ({
      id: milestone.id,
      title: milestone.title,
      description: milestone.description,
      targetDate: toDateOnly(milestone.targetDate),
      status: computeMilestoneStatus(milestone.targetDate, currentDate),
    })),
    kpis: project.kpis.map((kpi) => {
      // Versions are sorted newest first: the first one is the current commitment.
      const commitments = kpi.commitments.map(toCommitment);
      return {
        id: kpi.id,
        name: kpi.name,
        unit: kpi.unit,
        type: kpi.type,
        aggregation: kpi.aggregation,
        frequency: kpi.frequency,
        milestoneTitle: kpi.milestone?.title ?? null,
        current: commitments[0] ?? null,
        commitments,
      };
    }),
  };
}

/** Choices for the create-project form. Only for roles allowed to create projects. */
export async function getCreateProjectOptions(
  user: AuthenticatedUser | null | undefined
): Promise<CreateProjectOptions> {
  assertHasRole(user, MANAGER_ROLES);
  const [grants, users, programs] = await Promise.all([
    prisma.donorGrant.findMany({
      orderBy: [{ partner: { name: "asc" } }, { title: "asc" }],
      select: { id: true, title: true, partner: { select: { name: true } } },
    }),
    prisma.user.findMany({
      where: { role: { in: [...ROLES] } },
      orderBy: { name: "asc" },
      select: { id: true, name: true, email: true, role: true },
    }),
    prisma.programTemplate.findMany({
      where: { archivedAt: null },
      orderBy: { name: "asc" },
      select: { id: true, name: true, siteLabel: true },
    }),
  ]);
  return {
    programs,
    grants: grants.map((grant) => ({
      id: grant.id,
      label: `${grant.partner.name}: ${grant.title}`,
    })),
    users: users.map((row) => ({ ...row, role: parseRole(row.role) ?? "ops" })),
  };
}
