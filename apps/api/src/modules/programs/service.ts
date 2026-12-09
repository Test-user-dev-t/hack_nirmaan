import { Prisma } from "@prisma/client";
import {
  MANAGER_ROLES,
  ROLES,
  idSchema,
  programTemplateSchema,
  type ProgramTemplateDetail,
  type ProgramTemplateSummary,
} from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { writeAudit, type AuditRequestMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { assertHasRole, type AuthenticatedUser } from "@/lib/permissions";
import { ProjectInputError } from "@/modules/projects/errors";

/* Program templates describe a kind of work. A project copies one when it is created, so changing
   or archiving a template never alters a project that already exists. Staff read them; admin and
   partnership manage them. */

const detailInclude = {
  kpis: { orderBy: [{ sortOrder: "asc" }, { name: "asc" }] },
  milestones: { orderBy: [{ sortOrder: "asc" }, { dueAfterDays: "asc" }] },
  _count: { select: { projects: true } },
} satisfies Prisma.ProgramTemplateInclude;

type TemplateRow = Prisma.ProgramTemplateGetPayload<{ include: typeof detailInclude }>;

function toSummary(row: TemplateRow): ProgramTemplateSummary {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    siteLabel: row.siteLabel,
    kpiCount: row.kpis.length,
    milestoneCount: row.milestones.length,
    projectCount: row._count.projects,
    archivedAt: row.archivedAt?.toISOString() ?? null,
  };
}

export { detailInclude, toSummary };

function toDetail(row: TemplateRow): ProgramTemplateDetail {
  return {
    ...toSummary(row),
    kpis: row.kpis.map((k) => ({
      id: k.id,
      name: k.name,
      unit: k.unit,
      type: k.type,
      aggregation: k.aggregation,
      frequency: k.frequency,
    })),
    milestones: row.milestones.map((m) => ({
      id: m.id,
      title: m.title,
      description: m.description,
      dueAfterDays: m.dueAfterDays,
    })),
  };
}

function manager(user: AuthenticatedUser | null | undefined): AuthenticatedUser {
  assertHasRole(user, MANAGER_ROLES);
  return user;
}

const notFound = () => new ApiError(404, "not_found", "Program template not found.");

export async function listProgramTemplates(
  user: AuthenticatedUser | null | undefined,
  includeArchived: boolean
): Promise<{ templates: ProgramTemplateSummary[] }> {
  assertHasRole(user, ROLES);
  const rows = await prisma.programTemplate.findMany({
    where: includeArchived ? {} : { archivedAt: null },
    orderBy: { name: "asc" },
    include: detailInclude,
  });
  return { templates: rows.map(toSummary) };
}

export async function getProgramTemplate(
  user: AuthenticatedUser | null | undefined,
  templateId: string
): Promise<{ template: ProgramTemplateDetail }> {
  assertHasRole(user, ROLES);
  const row = await prisma.programTemplate.findUnique({ where: { id: idSchema.parse(templateId) }, include: detailInclude });
  if (!row) throw notFound();
  return { template: toDetail(row) };
}

type TemplateData = ReturnType<typeof programTemplateSchema.parse>;

const kpiRows = (templateId: string, kpis: TemplateData["kpis"]) =>
  kpis.map((kpi, index) => ({ ...kpi, templateId, sortOrder: index }));

const milestoneRows = (templateId: string, milestones: TemplateData["milestones"]) =>
  milestones.map((milestone, index) => ({ ...milestone, templateId, sortOrder: index }));

function summaryJson(data: TemplateData): Prisma.InputJsonObject {
  return {
    name: data.name,
    siteLabel: data.siteLabel,
    kpis: data.kpis.map((k) => k.name),
    milestones: data.milestones.map((m) => m.title),
  };
}

const duplicateName = () => new ProjectInputError("A program template with this name already exists.", "name");

export async function createProgramTemplate(
  user: AuthenticatedUser | null | undefined,
  input: unknown,
  meta: AuditRequestMeta = {}
): Promise<{ id: string }> {
  const actor = manager(user);
  const data = programTemplateSchema.parse(input);
  try {
    return await prisma.$transaction(async (tx) => {
      const row = await tx.programTemplate.create({
        data: { name: data.name, description: data.description, siteLabel: data.siteLabel },
      });
      await tx.kpiTemplate.createMany({ data: kpiRows(row.id, data.kpis) });
      await tx.milestoneTemplate.createMany({ data: milestoneRows(row.id, data.milestones) });
      await writeAudit(tx, { actorId: actor.id, entityType: "program_template", entityId: row.id, action: "create", after: summaryJson(data), ...meta });
      return { id: row.id };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw duplicateName();
    throw error;
  }
}

/**
 * Replace a template's name, site label, KPIs and milestones in one step. Nothing points at the
 * template's KPI and milestone rows (projects hold copies), so they can be rewritten safely.
 */
export async function updateProgramTemplate(
  user: AuthenticatedUser | null | undefined,
  templateId: string,
  input: unknown,
  meta: AuditRequestMeta = {}
): Promise<{ id: string }> {
  const actor = manager(user);
  const id = idSchema.parse(templateId);
  const data = programTemplateSchema.parse(input);
  try {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.programTemplate.findUnique({ where: { id }, include: detailInclude });
      if (!before) throw notFound();
      if (before.archivedAt) throw new ApiError(409, "conflict", "Restore this template before changing it.");
      await tx.programTemplate.update({
        where: { id },
        data: { name: data.name, description: data.description, siteLabel: data.siteLabel },
      });
      await tx.kpiTemplate.deleteMany({ where: { templateId: id } });
      await tx.milestoneTemplate.deleteMany({ where: { templateId: id } });
      await tx.kpiTemplate.createMany({ data: kpiRows(id, data.kpis) });
      await tx.milestoneTemplate.createMany({ data: milestoneRows(id, data.milestones) });
      await writeAudit(tx, {
        actorId: actor.id,
        entityType: "program_template",
        entityId: id,
        action: "change",
        before: {
          name: before.name,
          siteLabel: before.siteLabel,
          kpis: before.kpis.map((k) => k.name),
          milestones: before.milestones.map((m) => m.title),
        },
        after: summaryJson(data),
        ...meta,
      });
      return { id };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw duplicateName();
    throw error;
  }
}

/** Archive hides a template from new projects. Projects already started from it are unchanged. */
export async function setProgramTemplateArchived(
  user: AuthenticatedUser | null | undefined,
  templateId: string,
  archived: boolean,
  meta: AuditRequestMeta = {}
): Promise<{ id: string; archivedAt: string | null }> {
  const actor = manager(user);
  const id = idSchema.parse(templateId);
  return prisma.$transaction(async (tx) => {
    const row = await tx.programTemplate.findUnique({ where: { id }, select: { name: true, archivedAt: true } });
    if (!row) throw notFound();
    if (Boolean(row.archivedAt) === archived) {
      throw new ApiError(409, "conflict", archived ? "This template is already archived." : "This template is already active.");
    }
    const archivedAt = archived ? new Date() : null;
    await tx.programTemplate.update({ where: { id }, data: { archivedAt } });
    await writeAudit(tx, {
      actorId: actor.id,
      entityType: "program_template",
      entityId: id,
      action: archived ? "archive" : "restore",
      after: { name: row.name },
      ...meta,
    });
    return { id, archivedAt: archivedAt?.toISOString() ?? null };
  });
}

