import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { hashPassword } from "better-auth/crypto";
import { createPersonSchema, type PeopleOptions } from "@nirman/shared";
import { writeAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { assertHasRole, type AuthenticatedUser } from "@/lib/permissions";
import { ProjectInputError } from "@/modules/projects/errors";

const ADMIN = ["admin"] as const;

/** Sites and funders to choose from, and the field coordinators and funder contacts already set up. */
export async function getPeopleOptions(user: AuthenticatedUser | null | undefined): Promise<PeopleOptions> {
  assertHasRole(user, ADMIN);
  const [sites, partners, field, contacts] = await Promise.all([
    prisma.site.findMany({
      orderBy: [{ project: { name: "asc" } }, { name: "asc" }],
      select: { id: true, name: true, projectId: true, project: { select: { name: true } } },
    }),
    prisma.partner.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.projectMember.findMany({
      where: { role: "FIELD" },
      orderBy: { createdAt: "asc" },
      select: { user: { select: { id: true, name: true, email: true } }, site: { select: { name: true } }, project: { select: { name: true } } },
    }),
    prisma.partnerContact.findMany({
      where: { revokedAt: null },
      orderBy: { createdAt: "asc" },
      select: { canSeeFinancials: true, user: { select: { id: true, name: true, email: true } }, partner: { select: { name: true } } },
    }),
  ]);
  return {
    sites: sites.map((s) => ({ id: s.id, name: s.name, projectId: s.projectId, projectName: s.project.name })),
    partners,
    people: [
      ...field.map((m) => ({ ...m.user, role: "field" as const, scope: `${m.site?.name ?? "No site"}, ${m.project.name}` })),
      ...contacts.map((c) => ({
        ...c.user,
        role: "donor" as const,
        scope: `${c.partner.name}${c.canSeeFinancials ? " (can see money)" : ""}`,
      })),
    ],
  };
}

/**
 * Create a field coordinator with their one site, or a funder contact with their partner.
 * Admin only. No email is sent; the admin passes the password on.
 */
export async function createPerson(user: AuthenticatedUser | null | undefined, input: unknown): Promise<{ id: string }> {
  assertHasRole(user, ADMIN);
  const data = createPersonSchema.parse(input);
  if (data.role === "field") {
    const site = await prisma.site.findFirst({ where: { id: data.siteId, projectId: data.projectId }, select: { id: true } });
    if (!site) throw new ProjectInputError("That site is not part of the chosen project.", "siteId");
  } else if (!(await prisma.partner.findUnique({ where: { id: data.partnerId }, select: { id: true } }))) {
    throw new ProjectInputError("That funder no longer exists.", "partnerId");
  }

  const id = randomUUID();
  const password = await hashPassword(data.password);
  try {
    await prisma.$transaction(async (tx) => {
      await tx.user.create({ data: { id, name: data.name, email: data.email, emailVerified: true, role: data.role } });
      await tx.account.create({ data: { id: randomUUID(), accountId: id, providerId: "credential", userId: id, password } });
      if (data.role === "field") {
        const member = await tx.projectMember.create({
          data: { projectId: data.projectId, userId: id, role: "FIELD", siteId: data.siteId },
        });
        await writeAudit(tx, {
          actorId: user.id,
          entityType: "project_member",
          entityId: member.id,
          action: "create",
          after: { userId: id, email: data.email, role: "FIELD", projectId: data.projectId, siteId: data.siteId },
        });
      } else {
        const contact = await tx.partnerContact.create({
          data: { partnerId: data.partnerId, userId: id, canSeeFinancials: data.canSeeFinancials, invitedById: user.id },
        });
        await writeAudit(tx, {
          actorId: user.id,
          entityType: "partner_contact",
          entityId: contact.id,
          action: "create",
          after: { userId: id, email: data.email, partnerId: data.partnerId, canSeeFinancials: data.canSeeFinancials },
        });
      }
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new ProjectInputError("Someone with this email already has an account.", "email");
    }
    throw error;
  }
  return { id };
}
