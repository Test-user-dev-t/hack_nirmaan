import { parseDateOnly } from "@nirman/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createLogin, signedIn, truncateFixtures, type SignedInClient } from "@/__tests__/http-fixtures";
import { createApp } from "@/app";
import { prisma } from "@/lib/db";

const app = createApp();
const projectId = "members-project";
const path = `/api/projects/${projectId}/members`;
const managerId = "members-manager";
const membershipId = "members-assignment";
const outsiderId = "members-outsider";

describe("project membership governance (HTTP and Postgres)", () => {
  let admin: SignedInClient;
  let manager: SignedInClient;
  let outsider: SignedInClient;

  beforeEach(async () => {
    await truncateFixtures();
    const adminUser = await createLogin("admin", "members-admin");
    const managerUser = await createLogin("partnership", managerId);
    const outsideUser = await createLogin("partnership", outsiderId);
    await prisma.project.create({
      data: {
        id: projectId, code: "TEAM-1", name: "Project team", createdById: adminUser.id,
        startDate: parseDateOnly("2026-01-01"), endDate: parseDateOnly("2026-12-31"),
        members: { create: { id: membershipId, userId: managerId, role: "PARTNERSHIP_MANAGER" } },
      },
    });
    admin = await signedIn(app, adminUser.email);
    manager = await signedIn(app, managerUser.email);
    outsider = await signedIn(app, outsideUser.email);
  });

  afterAll(async () => {
    await truncateFixtures();
    await prisma.$disconnect();
  });

  it("rejects an outsider, then grants and revokes project access with audited membership changes", async () => {
    await outsider.get(path).expect(403);
    const refused = await outsider.post(path).send({}).expect(403);
    expect(refused.body.error.code).toBe("forbidden");
    await outsider.delete(`${path}/${membershipId}`).expect(403);

    const added = await manager.post(path).send({ userId: outsiderId, role: "PARTNERSHIP_MANAGER" }).expect(201);
    const id: string = added.body.id;
    const listed = await outsider.get(path).expect(200);
    expect(listed.body.members).toContainEqual(expect.objectContaining({
      id, userId: outsiderId, projectRole: "PARTNERSHIP_MANAGER",
    }));

    await manager.delete(`${path}/${id}`).expect(200, { removed: true });
    await outsider.get(path).expect(403);
    const entries = await prisma.auditLog.findMany({
      where: { entityType: "project_member", entityId: id, actorId: managerId },
    });
    expect(entries).toHaveLength(2);
    expect(entries).toEqual(expect.arrayContaining([
      expect.objectContaining({ action: "create", afterJson: expect.objectContaining({ projectId, userId: outsiderId }) }),
      expect.objectContaining({ action: "remove", beforeJson: expect.objectContaining({ projectId, userId: outsiderId }) }),
    ]));
  });

  it("rejects removal of the last partnership manager, even by an admin", async () => {
    const response = await admin.delete(`${path}/${membershipId}`).expect(409);
    expect(response.body.error).toMatchObject({
      code: "conflict", message: expect.stringMatching(/at least one Partnership Manager/),
    });
    expect(await prisma.projectMember.count({ where: { projectId } })).toBe(1);
    expect(await prisma.auditLog.count()).toBe(0);
  });

  it.each(["disabled", "demoted"] as const)("does not count a %s account as a remaining partnership manager", async (status) => {
    await admin.post(path).send({ userId: outsiderId, role: "PARTNERSHIP_MANAGER" }).expect(201);
    if (status === "disabled") {
      await admin.post(`/api/people/${outsiderId}/disable`).send({ reason: "Leaving the project" }).expect(200);
    } else {
      await admin.patch(`/api/people/${outsiderId}/role`).send({ role: "ops" }).expect(200);
    }
    await admin.delete(`${path}/${membershipId}`).expect(409);
    await admin.patch(`/api/people/${managerId}/role`).send({ role: "ops" }).expect(409);
    expect(await prisma.projectMember.findUnique({ where: { id: membershipId } })).not.toBeNull();
    expect(await prisma.auditLog.count({ where: { entityId: membershipId, action: "remove" } })).toBe(0);
  });
});
