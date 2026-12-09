import { Prisma } from "@prisma/client";
import {
  MANAGER_ROLES,
  PARTNERSHIP_VIEW_ROLES,
  fundingSchema,
  grantSchema,
  idSchema,
  partnerSchema,
  toDateOnly,
  type FundedProject,
  type GrantDetail,
  type GrantSummary,
  type PartnerDetail,
  type PartnerListItem,
} from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { plainSearch, type PageRequest } from "@/lib/pagination";
import { writeAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { assertHasRole, assertProjectAccess, staffProjectFilter, type AuthenticatedUser } from "@/lib/permissions";
import { ProjectInputError } from "@/modules/projects/errors";
import { assertGrantCovers } from "./allocation";

/* Partnership manages organisation-wide funders and grants. Administrators can read across
   all projects, while partnership sees project names within their membership. */

const grantInclude = {
  partner: { select: { name: true } },
  funding: {
    orderBy: { createdAt: "asc" },
    include: { project: { select: { id: true, code: true, name: true, members: { select: { userId: true } } } } },
  },
} satisfies Prisma.DonorGrantInclude;

type GrantRow = Prisma.DonorGrantGetPayload<{ include: typeof grantInclude }>;
type ProjectRow = GrantRow["funding"][number]["project"];

function canSee(user: AuthenticatedUser, project: ProjectRow): boolean {
  return user.role === "admin" || project.members.some((member) => member.userId === user.id);
}

function fundedProject(user: AuthenticatedUser, project: ProjectRow): FundedProject {
  return canSee(user, project)
    ? { projectId: project.id, label: `${project.code} · ${project.name}` }
    : { projectId: null, label: "A project you are not a member of" };
}

function toGrantSummary(row: GrantRow): GrantSummary {
  const allocated = row.funding.reduce((sum, f) => sum.add(f.amount), new Prisma.Decimal(0));
  return {
    id: row.id,
    partnerId: row.partnerId,
    partnerName: row.partner.name,
    title: row.title,
    agreementRef: row.agreementRef,
    fundOrigin: row.fundOrigin,
    restriction: row.restriction,
    onBehalfOf: row.onBehalfOf,
    unitCost: row.unitCost?.toFixed(2) ?? null,
    unitLabel: row.unitLabel,
    allowedCategories: row.allowedCategories,
    unitsFunded: row.unitCost && !row.unitCost.isZero() ? row.totalAmount.div(row.unitCost).floor().toString() : null,
    currency: row.currency,
    totalAmount: row.totalAmount.toFixed(2),
    allocated: allocated.toFixed(2),
    remaining: row.totalAmount.sub(allocated).toFixed(2),
    startDate: toDateOnly(row.startDate),
    endDate: row.endDate ? toDateOnly(row.endDate) : null,
  };
}

function manager(user: AuthenticatedUser | null | undefined): AuthenticatedUser {
  assertHasRole(user, MANAGER_ROLES);
  return user;
}

const notFound = (what: string) => new ApiError(404, "not_found", `${what} not found.`);

const partnerListWhere = (q: string | undefined): Prisma.PartnerWhereInput =>
  q ? { OR: [{ name: { contains: plainSearch(q), mode: "insensitive" } }, { contactName: { contains: plainSearch(q), mode: "insensitive" } }] } : {};

export async function countPartners(user: AuthenticatedUser | null | undefined, q?: string): Promise<number> {
  assertHasRole(user, PARTNERSHIP_VIEW_ROLES);
  return prisma.partner.count({ where: partnerListWhere(q) });
}

export async function listPartners(user: AuthenticatedUser | null | undefined, page?: PageRequest): Promise<PartnerListItem[]> {
  assertHasRole(user, PARTNERSHIP_VIEW_ROLES);
  const rows = await prisma.partner.findMany({
    where: partnerListWhere(page?.q),
    orderBy: [{ name: "asc" }, { id: "asc" }],
    ...(page ? { skip: page.offset, take: page.limit } : {}),
    include: { grants: { select: { funding: { select: { projectId: true } } } } },
  });
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind,
    name: row.name,
    contactName: row.contactName,
    contactEmail: row.contactEmail,
    grantCount: row.grants.length,
    projectCount: new Set(row.grants.flatMap((g) => g.funding.map((f) => f.projectId))).size,
  }));
}

export async function getPartner(
  user: AuthenticatedUser | null | undefined,
  partnerId: string
): Promise<PartnerDetail> {
  assertHasRole(user, PARTNERSHIP_VIEW_ROLES);
  const row = await prisma.partner.findUnique({
    where: { id: idSchema.parse(partnerId) },
    include: { grants: { orderBy: { startDate: "desc" }, include: grantInclude } },
  });
  if (!row) throw notFound("Partner");

  const projects = new Map<string, ProjectRow>();
  for (const grant of row.grants) for (const f of grant.funding) projects.set(f.project.id, f.project);
  const visible = [...projects.values()].map((project) => fundedProject(user, project));
  return {
    id: row.id,
    kind: row.kind,
    name: row.name,
    contactName: row.contactName,
    contactEmail: row.contactEmail,
    grantCount: row.grants.length,
    projectCount: projects.size,
    grants: row.grants.map(toGrantSummary),
    projects: visible.sort((a, b) => Number(a.projectId === null) - Number(b.projectId === null) || a.label.localeCompare(b.label)),
  };
}

export async function createPartner(user: AuthenticatedUser | null | undefined, input: unknown): Promise<{ id: string }> {
  const actor = manager(user);
  const data = partnerSchema.parse(input);
  return prisma.$transaction(async (tx) => {
    const partner = await tx.partner.create({ data });
    await writeAudit(tx, { actorId: actor.id, entityType: "partner", entityId: partner.id, action: "create", after: data });
    return { id: partner.id };
  });
}

export async function updatePartner(
  user: AuthenticatedUser | null | undefined,
  partnerId: string,
  input: unknown
): Promise<{ id: string }> {
  const actor = manager(user);
  const id = idSchema.parse(partnerId);
  const data = partnerSchema.parse(input);
  return prisma.$transaction(async (tx) => {
    const before = await tx.partner.findUnique({ where: { id }, select: { kind: true, name: true, contactName: true, contactEmail: true } });
    if (!before) throw notFound("Partner");
    await tx.partner.update({ where: { id }, data });
    await writeAudit(tx, { actorId: actor.id, entityType: "partner", entityId: id, action: "change", before, after: data });
    return { id };
  });
}

export async function createGrant(
  user: AuthenticatedUser | null | undefined,
  partnerId: string,
  input: unknown
): Promise<{ id: string }> {
  const actor = manager(user);
  const id = idSchema.parse(partnerId);
  const data = grantSchema.parse(input);
  if (!(await prisma.partner.count({ where: { id } }))) throw notFound("Partner");
  return prisma.$transaction(async (tx) => {
    const grant = await tx.donorGrant.create({ data: { ...data, partnerId: id } });
    await writeAudit(tx, { actorId: actor.id, entityType: "donor_grant", entityId: grant.id, action: "create", after: { partnerId: id, ...data } });
    return { id: grant.id };
  });
}

export async function getGrant(user: AuthenticatedUser | null | undefined, grantId: string): Promise<GrantDetail> {
  assertHasRole(user, PARTNERSHIP_VIEW_ROLES);
  const row = await prisma.donorGrant.findUnique({ where: { id: idSchema.parse(grantId) }, include: grantInclude });
  if (!row) throw notFound("Grant");
  const projects = await prisma.project.findMany({
    where: staffProjectFilter(user),
    orderBy: { code: "asc" },
    select: { id: true, code: true, name: true },
  });
  return {
    ...toGrantSummary(row),
    funding: row.funding.map((f) => ({ ...fundedProject(user, f.project), amount: f.amount.toFixed(2) })),
    linkableProjects: projects.map((p) => ({ id: p.id, label: `${p.code} · ${p.name}` })),
  };
}

export async function updateGrant(
  user: AuthenticatedUser | null | undefined,
  grantId: string,
  input: unknown
): Promise<{ id: string }> {
  const actor = manager(user);
  const id = idSchema.parse(grantId);
  const data = grantSchema.parse(input);
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "donor_grant" WHERE "id" = ${id} FOR UPDATE`;
    const before = await tx.donorGrant.findUnique({ where: { id }, include: { funding: { select: { amount: true } } } });
    if (!before) throw notFound("Grant");
    const allocated = before.funding.reduce((sum, f) => sum.add(f.amount), new Prisma.Decimal(0));
    if (allocated.greaterThan(data.totalAmount)) {
      throw new ProjectInputError(
        `Projects already have ${before.currency} ${allocated.toFixed(2)} of this grant. Lower their allocations first.`,
        "totalAmount"
      );
    }
    // Money already received keeps the origin it was booked under (FCRA money is reported apart).
    if (data.fundOrigin !== before.fundOrigin && (await tx.fundReceipt.count({ where: { grantId: id } }))) {
      throw new ProjectInputError("Money has been received under this grant, so where it comes from cannot change.", "fundOrigin");
    }
    await tx.donorGrant.update({ where: { id }, data });
    const previous = {
      title: before.title,
      agreementRef: before.agreementRef,
      fundOrigin: before.fundOrigin,
      restriction: before.restriction,
      onBehalfOf: before.onBehalfOf,
      unitCost: before.unitCost?.toFixed(2) ?? null,
      unitLabel: before.unitLabel,
      allowedCategories: before.allowedCategories,
      totalAmount: before.totalAmount.toFixed(2),
      currency: before.currency,
      startDate: before.startDate,
      endDate: before.endDate,
    };
    await writeAudit(tx, { actorId: actor.id, entityType: "donor_grant", entityId: id, action: "change", before: previous, after: data });
    return { id };
  });
}

/** Link a grant to a project, or change the amount allocated. The user must be on the project. */
export async function setFunding(
  user: AuthenticatedUser | null | undefined,
  grantId: string,
  projectId: string,
  input: unknown
): Promise<{ amount: string }> {
  manager(user);
  const actor = await assertProjectAccess(user, projectId, MANAGER_ROLES);
  const grant = idSchema.parse(grantId);
  const project = idSchema.parse(projectId);
  const { amount } = fundingSchema.parse(input);
  return prisma.$transaction(async (tx) => {
    await assertGrantCovers(tx, grant, project, amount, "amount");
    const key = { projectId_grantId: { projectId: project, grantId: grant } };
    const before = await tx.projectFunding.findUnique({ where: key });
    await tx.projectFunding.upsert({ where: key, create: { projectId: project, grantId: grant, amount }, update: { amount } });
    await writeAudit(tx, {
      actorId: actor.id,
      entityType: "project_funding",
      entityId: `${project}:${grant}`,
      action: before ? "change" : "create",
      before: before ? { amount: before.amount.toFixed(2) } : undefined,
      after: { projectId: project, grantId: grant, amount },
    });
    return { amount };
  });
}
