import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import {
  AuthorizationError,
  assertHasRole,
  assertProjectAccess,
  hasRole,
  isProjectMember,
  type AuthenticatedUser,
} from "@/lib/permissions";

const adminUser: AuthenticatedUser = {
  id: "perm-admin",
  email: "perm-admin@nirman.org",
  name: "Perm Admin",
  role: "admin",
};

const partnershipUser: AuthenticatedUser = {
  id: "perm-part",
  email: "perm-part@nirman.org",
  name: "Perm Partnership",
  role: "partnership",
};

const opsMemberUser: AuthenticatedUser = {
  id: "perm-ops-member",
  email: "perm-ops-member@nirman.org",
  name: "Perm Ops Member",
  role: "ops",
};

const opsOutsiderUser: AuthenticatedUser = {
  id: "perm-ops-outsider",
  email: "perm-ops-outsider@nirman.org",
  name: "Perm Ops Outsider",
  role: "ops",
};

async function truncateAll(): Promise<void> {
  await prisma.$executeRawUnsafe(`
    TRUNCATE TABLE
      "audit_log",
      "report_snapshot",
      "expense_entry",
      "fund_receipt",
      "comment",
      "review",
      "evidence",
      "submission_activity_status",
      "submission_kpi_value",
      "submission",
      "planned_value",
      "commitment_acknowledgement",
      "commitment_version",
      "kpi",
      "activity",
      "milestone",
      "site",
      "project_member",
      "project_funding",
      "project",
      "kpi_template",
      "program_template",
      "donor_grant",
      "partner",
      "uploaded_photo",
      "verification",
      "account",
      "session",
      "user"
    RESTART IDENTITY CASCADE
  `);
}

describe("server permission checks", () => {
  beforeEach(async () => {
    await truncateAll();

    await prisma.user.createMany({
      data: [adminUser, partnershipUser, opsMemberUser, opsOutsiderUser].map(
        (u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          role: u.role,
          emailVerified: true,
        })
      ),
    });

    await prisma.project.create({
      data: {
        id: "proj-1",
        code: "PROJ-001",
        name: "Test Project",
        status: "ACTIVE",
        startDate: new Date("2026-01-01"),
        endDate: new Date("2026-12-31"),
        createdById: partnershipUser.id,
      },
    });

    await prisma.projectMember.create({
      data: {
        projectId: "proj-1",
        userId: opsMemberUser.id,
        role: "OPS_MANAGER",
      },
    });
  });

  afterAll(async () => {
    await truncateAll();
    await prisma.$disconnect();
  });

  it("checks roles accurately", () => {
    expect(hasRole(null, ["admin"])).toBe(false);
    expect(hasRole(opsMemberUser, ["ops", "admin"])).toBe(true);
    expect(hasRole(opsMemberUser, ["partnership"])).toBe(false);

    expect(() => assertHasRole(null, ["ops"])).toThrowError(AuthorizationError);
    expect(() => assertHasRole(opsMemberUser, ["partnership"])).toThrowError(
      AuthorizationError
    );
    expect(() =>
      assertHasRole(partnershipUser, ["partnership"])
    ).not.toThrow();
  });

  it("checks project_member in Postgres and rejects users outside the project", async () => {
    expect(await isProjectMember(opsMemberUser.id, "proj-1")).toBe(true);
    expect(await isProjectMember(opsOutsiderUser.id, "proj-1")).toBe(false);
    expect(await isProjectMember(partnershipUser.id, "proj-1")).toBe(false);

    await expect(
      assertProjectAccess(opsOutsiderUser, "proj-1", ["ops", "partnership"])
    ).rejects.toThrowError("You do not have access to this project.");

    await expect(
      assertProjectAccess(partnershipUser, "proj-1", ["ops", "partnership"])
    ).rejects.toThrowError("You do not have access to this project.");
  });

  it("allows assigned project members and org admins with matching role", async () => {
    await expect(
      assertProjectAccess(opsMemberUser, "proj-1", ["ops"])
    ).resolves.toEqual(opsMemberUser);

    await expect(
      assertProjectAccess(adminUser, "proj-1", ["admin", "ops"])
    ).resolves.toEqual(adminUser);
  });
});
