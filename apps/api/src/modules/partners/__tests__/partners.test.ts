import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { parseDateOnly, type Role } from "@nirman/shared";
import { prisma } from "@/lib/db";
import { AuthorizationError, type AuthenticatedUser } from "@/lib/permissions";
import { ProjectInputError } from "@/modules/projects/errors";
import { createProject } from "@/modules/projects/service";
import { createGrant, createPartner, getGrant, getPartner, setFunding, updateGrant, updatePartner } from "../service";

function user(id: string, role: Role): AuthenticatedUser {
  return { id, role, name: id, email: `${id}@nirman.org` };
}
const admin = user("pg-admin", "admin");
const partnership = user("pg-part", "partnership");
const otherPartnership = user("pg-part2", "partnership");
const ops = user("pg-ops", "ops");
const grantInput = { title: "FY26", totalAmount: "100000.00", currency: "INR", startDate: "2026-04-01" };

async function truncateAll(): Promise<void> {
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE "partner", "user" RESTART IDENTITY CASCADE`);
}

async function project(id: string, members: AuthenticatedUser[]) {
  await prisma.project.create({
    data: {
      id, code: id.toUpperCase(), name: `Project ${id}`, startDate: parseDateOnly("2026-04-01"), endDate: parseDateOnly("2027-03-31"),
      createdById: partnership.id,
      members: { create: members.map((m) => ({ userId: m.id, role: "PARTNERSHIP_MANAGER" as const })) },
    },
  });
}

describe("partners, grants and funding (real Postgres)", () => {
  let grantId = "";
  let partnerId = "";

  beforeEach(async () => {
    await truncateAll();
    await prisma.user.createMany({ data: [admin, partnership, otherPartnership, ops].map((u) => ({ ...u, emailVerified: true })) });
    await project("pg-a", [partnership]);
    await project("pg-b", [partnership]);
    await project("pg-c", [otherPartnership]);
    partnerId = (await createPartner(partnership, { name: "Sahyog", contactEmail: "csr@sahyog.org" })).id;
    grantId = (await createGrant(partnership, partnerId, grantInput)).id;
  });

  afterAll(async () => {
    await truncateAll();
    await prisma.$disconnect();
  });

  it("does not let ops create or edit partners, grants or funding", async () => {
    await expect(createPartner(ops, { name: "X" })).rejects.toThrow(AuthorizationError);
    await expect(updatePartner(ops, partnerId, { name: "X" })).rejects.toThrow(AuthorizationError);
    await expect(createGrant(ops, partnerId, grantInput)).rejects.toThrow(AuthorizationError);
    await expect(updateGrant(ops, grantId, grantInput)).rejects.toThrow(AuthorizationError);
    await expect(setFunding(ops, grantId, "pg-a", { amount: "1.00" })).rejects.toThrow(AuthorizationError);
    await expect(getPartner(ops, partnerId)).rejects.toThrow(AuthorizationError);
  });

  it("reads back a grant that funds two projects", async () => {
    await setFunding(partnership, grantId, "pg-a", { amount: "60000.50" });
    await setFunding(partnership, grantId, "pg-b", { amount: "39999.50" });
    const grant = await getGrant(partnership, grantId);
    expect(grant).toMatchObject({ totalAmount: "100000.00", allocated: "100000.00", remaining: "0.00" });
    expect(grant.funding).toEqual([
      { projectId: "pg-a", label: "PG-A · Project pg-a", amount: "60000.50" },
      { projectId: "pg-b", label: "PG-B · Project pg-b", amount: "39999.50" },
    ]);
    expect((await getPartner(partnership, partnerId)).projects.map((p) => p.projectId)).toEqual(["pg-a", "pg-b"]);
  });

  it("rejects allocations beyond the grant amount, however they are made", async () => {
    await setFunding(partnership, grantId, "pg-a", { amount: "60000" });
    await expect(setFunding(partnership, grantId, "pg-b", { amount: "40000.01" })).rejects.toThrow("only INR 40000.00 left");
    await setFunding(partnership, grantId, "pg-b", { amount: "40000" });
    await expect(setFunding(partnership, grantId, "pg-a", { amount: "60000.01" })).rejects.toThrow(ProjectInputError);
    await expect(updateGrant(partnership, grantId, { ...grantInput, totalAmount: "99999.99" })).rejects.toThrow(ProjectInputError);
    await expect(
      createProject(partnership, {
        code: "PG-NEW", name: "New", grantId, fundingAmount: "1.00", startDate: "2026-04-01", endDate: "2027-03-31", memberIds: [],
      })
    ).rejects.toThrow(ProjectInputError);
    await expect(setFunding(partnership, grantId, "pg-a", { amount: "0" })).rejects.toThrow(z.ZodError);
    expect((await getGrant(admin, grantId)).allocated).toBe("100000.00");
  });

  it("only links projects the user is a member of, and hides names of others", async () => {
    await expect(setFunding(partnership, grantId, "pg-c", { amount: "10" })).rejects.toThrow(AuthorizationError);
    await setFunding(otherPartnership, grantId, "pg-c", { amount: "10" });
    const seen = await getGrant(partnership, grantId);
    expect(seen.funding).toEqual([{ projectId: null, label: "A project you are not a member of", amount: "10.00" }]);
    expect(seen.linkableProjects.map((p) => p.id)).toEqual(["pg-a", "pg-b"]);
    expect((await getGrant(admin, grantId)).funding[0]?.projectId).toBe("pg-c");
  });

  it("edits partners and grants and audits every change", async () => {
    await updatePartner(partnership, partnerId, { name: "Sahyog Foundation", contactName: "Asha" });
    await updateGrant(partnership, grantId, { ...grantInput, title: "FY26 revised", endDate: "2027-03-31" });
    await setFunding(partnership, grantId, "pg-a", { amount: "5" });
    await setFunding(partnership, grantId, "pg-a", { amount: "6" });
    expect(await getPartner(admin, partnerId)).toMatchObject({ name: "Sahyog Foundation", contactName: "Asha", contactEmail: null });
    expect((await getGrant(admin, grantId)).endDate).toBe("2027-03-31");
    const actions = await prisma.auditLog.findMany({ orderBy: { createdAt: "asc" }, select: { entityType: true, action: true } });
    expect(actions.map((a) => `${a.entityType}:${a.action}`)).toEqual([
      "partner:create", "donor_grant:create", "partner:change", "donor_grant:change", "project_funding:create", "project_funding:change",
    ]);
  });
});
