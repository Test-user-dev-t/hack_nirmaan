import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { AuthorizationError, type AuthenticatedUser } from "@/lib/permissions";
import type { Role } from "@nirman/shared";
import { ProjectInputError } from "../errors";
import { getCreateProjectOptions, getProjectDetail, listProjects } from "../queries";
import { addKpi, addMilestone, changeKpiTarget, createProject } from "../service";

function user(id: string, role: Role): AuthenticatedUser {
  return { id, role, name: id, email: `${id}@nirman.org` };
}

const admin = user("pr-admin", "admin");
const partnership = user("pr-part", "partnership");
const outsider = user("pr-outsider", "partnership");
const ops = user("pr-ops", "ops");

async function truncateAll(): Promise<void> {
  // TRUNCATE is the only way to clear the append-only tables.
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE "partner", "user" RESTART IDENTITY CASCADE`);
}

const projectInput = {
  code: "pr-001",
  name: "Project Test",
  grantId: "pr-grant",
  fundingAmount: "1000.00",
  startDate: "2026-01-01",
  endDate: "2027-01-01",
  memberIds: [ops.id],
};

const kpiInput = {
  name: "Students enrolled",
  unit: "students",
  type: "OUTCOME",
  aggregation: "CUMULATIVE",
  frequency: "MONTHLY",
  targetValue: "500",
  deadline: "2026-12-31",
};

const change = { targetValue: "650", deadline: "2027-01-01", reason: "Donor added two schools" };

async function setup() {
  const project = await createProject(partnership, projectInput);
  const kpi = await addKpi(partnership, project.id, kpiInput);
  return { projectId: project.id, kpiId: kpi.id };
}

function versions(kpiId: string) {
  return prisma.commitmentVersion.findMany({ where: { kpiId }, orderBy: { version: "asc" } });
}

describe("projects (real Postgres)", () => {
  beforeEach(async () => {
    await truncateAll();
    await prisma.user.createMany({
      data: [admin, partnership, outsider, ops].map((u) => ({ ...u, emailVerified: true })),
    });
    await prisma.partner.create({
      data: {
        id: "pr-partner",
        name: "Test Partner",
        grants: {
          create: { id: "pr-grant", title: "Grant", totalAmount: "5000", startDate: new Date("2026-01-01") },
        },
      },
    });
  });

  afterAll(async () => {
    await truncateAll();
    await prisma.$disconnect();
  });

  it("lets a member and an admin see a project, but not a non-member", async () => {
    const { projectId } = await setup();

    for (const viewer of [admin, partnership, ops]) {
      expect((await listProjects(viewer)).map((p) => p.id)).toEqual([projectId]);
      await expect(getProjectDetail(viewer, projectId)).resolves.toMatchObject({
        code: "PR-001",
        partners: ["Test Partner"],
      });
    }

    expect(await listProjects(outsider)).toEqual([]);
    await expect(getProjectDetail(outsider, projectId)).rejects.toThrow(AuthorizationError);
    await expect(getProjectDetail(null, projectId)).rejects.toThrow(AuthorizationError);
  });

  it("stops non-members and logged-out visitors from changing a project", async () => {
    const { projectId, kpiId } = await setup();
    for (const actor of [outsider, null]) {
      await expect(addMilestone(actor, projectId, { title: "x", targetDate: "2026-06-01" })).rejects.toThrow(AuthorizationError);
      await expect(addKpi(actor, projectId, { ...kpiInput, name: "Other" })).rejects.toThrow(AuthorizationError);
      await expect(changeKpiTarget(actor, projectId, kpiId, change)).rejects.toThrow(AuthorizationError);
    }
    expect(await versions(kpiId)).toHaveLength(1);
  });

  it("does not let ops create projects, plan them or change a target", async () => {
    const { projectId, kpiId } = await setup();

    await expect(createProject(ops, { ...projectInput, code: "PR-002" })).rejects.toThrow(AuthorizationError);
    await expect(getCreateProjectOptions(ops)).rejects.toThrow(AuthorizationError);
    await expect(addMilestone(ops, projectId, { title: "x", targetDate: "2026-06-01" })).rejects.toThrow(AuthorizationError);
    await expect(addKpi(ops, projectId, { ...kpiInput, name: "Other" })).rejects.toThrow(AuthorizationError);
    await expect(changeKpiTarget(ops, projectId, kpiId, change)).rejects.toThrow(AuthorizationError);

    expect(await prisma.project.count()).toBe(1);
    expect(await versions(kpiId)).toHaveLength(1);
  });

  it("adds a new commitment version on change and leaves the old one untouched", async () => {
    const { projectId, kpiId } = await setup();
    const [original] = await versions(kpiId);

    await expect(changeKpiTarget(partnership, projectId, kpiId, change)).resolves.toEqual({ version: 2 });

    const after = await versions(kpiId);
    expect(after).toHaveLength(2);
    expect(after[0]).toEqual(original);
    expect(after[1]).toMatchObject({ version: 2, reason: change.reason, changedById: partnership.id });

    const detail = await getProjectDetail(partnership, projectId);
    expect(detail?.kpis[0]?.current?.targetValue.toString()).toBe("650");
  });

  it("requires a reason and a real change", async () => {
    const { projectId, kpiId } = await setup();
    await expect(changeKpiTarget(partnership, projectId, kpiId, { ...change, reason: "  " })).rejects.toThrow(z.ZodError);
    await expect(
      changeKpiTarget(partnership, projectId, kpiId, { targetValue: "500.0", deadline: "2026-12-31", reason: "Same" })
    ).rejects.toThrow(ProjectInputError);
    expect(await versions(kpiId)).toHaveLength(1);
  });

  it("does not reach a KPI or milestone of another project through your own", async () => {
    const { kpiId } = await setup();
    const own = await createProject(outsider, { ...projectInput, code: "PR-OWN", memberIds: [] });
    const foreignMilestone = await addMilestone(partnership, (await listProjects(partnership))[0]!.id, {
      title: "Foreign",
      targetDate: "2026-06-01",
    });

    await expect(changeKpiTarget(outsider, own.id, kpiId, change)).rejects.toThrow(ProjectInputError);
    await expect(addKpi(outsider, own.id, { ...kpiInput, milestoneId: foreignMilestone.id })).rejects.toThrow(ProjectInputError);
    expect(await versions(kpiId)).toHaveLength(1);
  });

  it("rejects duplicate codes and bad dates", async () => {
    await createProject(partnership, projectInput);
    await expect(createProject(partnership, projectInput)).rejects.toThrow("already exists");
    await expect(
      createProject(partnership, { ...projectInput, code: "PR-009", endDate: "2025-01-01" })
    ).rejects.toThrow(z.ZodError);
  });

  it("writes an audit row for every create and change", async () => {
    const { projectId, kpiId } = await setup();
    await addMilestone(partnership, projectId, { title: "Launch", targetDate: "2026-06-01" });
    await changeKpiTarget(partnership, projectId, kpiId, change);

    const rows = await prisma.auditLog.findMany();
    expect(rows.map((row) => `${row.entityType}:${row.action}`).sort()).toEqual([
      "commitment_version:change_target",
      "kpi:create",
      "milestone:create",
      "project:create",
    ]);
    expect(rows.find((row) => row.action === "change_target")).toMatchObject({
      actorId: partnership.id,
      beforeJson: { version: 1, targetValue: "500" },
      afterJson: { version: 2, targetValue: "650" },
    });
  });
});
