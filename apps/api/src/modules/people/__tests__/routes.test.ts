import request from "supertest";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createLogin, signedIn, signIn, TEST_PASSWORD, truncateFixtures, type SignedInClient,
} from "@/__tests__/http-fixtures";
import { createApp } from "@/app";
import { prisma } from "@/lib/db";

const app = createApp();
const people = "/api/people";
const adminId = "people-admin";

describe("people governance (HTTP and Postgres)", () => {
  let admin: SignedInClient;
  let outsider: SignedInClient;

  beforeEach(async () => {
    await truncateFixtures();
    const adminUser = await createLogin("admin", adminId);
    const outsideUser = await createLogin("partnership", "people-outsider");
    admin = await signedIn(app, adminUser.email);
    outsider = await signedIn(app, outsideUser.email);
  });

  afterAll(async () => {
    await truncateFixtures();
    await prisma.$disconnect();
  });

  it("allows only admins to list, create and manage staff", async () => {
    await request(app).get(people).expect(401);
    await outsider.get(people).expect(403);
    await outsider.post(people).send({}).expect(403);
    await outsider.patch(`${people}/${adminId}/role`).send({}).expect(403);
    await outsider.post(`${people}/${adminId}/disable`).send({}).expect(403);
    await outsider.post(`${people}/${adminId}/enable`).expect(403);

    const staff = { email: "new-staff@nirman.org", name: "New staff", role: "ops" };
    const invalid = await admin.post(people).send({ ...staff, password: "short" }).expect(400);
    expect(invalid.body.error).toMatchObject({
      code: "validation_failed",
      fieldErrors: { password: expect.any(String) },
    });
    const created = await admin.post(people).send({ ...staff, password: TEST_PASSWORD }).expect(201);
    const id: string = created.body.id;
    const newStaff = await signedIn(app, staff.email);
    expect((await newStaff.get("/api/me").expect(200)).body.user).toMatchObject({ ...staff, id });
    expect((await admin.get(people).expect(200)).body.staff).toContainEqual(
      expect.objectContaining({ ...staff, id, disabledAt: null }),
    );

    await admin.patch(`${people}/${id}/role`).send({ role: "partnership" }).expect(200);
    expect((await newStaff.get("/api/me").expect(200)).body.user.role).toBe("partnership");
    const audit = await prisma.auditLog.findMany({ where: { entityType: "user", entityId: id } });
    expect(audit).toHaveLength(2);
    expect(audit).toEqual(expect.arrayContaining([
      expect.objectContaining({ actorId: adminId, action: "create", afterJson: staff }),
      expect.objectContaining({
        actorId: adminId,
        action: "role_change",
        beforeJson: { role: "ops", email: staff.email },
        afterJson: { role: "partnership", email: staff.email },
      }),
    ]));
  });

  it("shows explicit project assignments to admins only", async () => {
    const project = await prisma.project.create({
      data: { code: "V6-ASSIGN", name: "Assigned project", startDate: new Date("2026-01-01"),
        endDate: new Date("2026-12-31"), createdById: adminId },
    });
    await prisma.projectMember.create({
      data: { projectId: project.id, userId: "people-outsider", role: "PARTNERSHIP_MANAGER" },
    });
    const legacyProject = await prisma.project.create({
      data: { code: "V6-LEGACY", name: "Legacy project", startDate: new Date("2026-01-01"),
        endDate: new Date("2026-12-31"), createdById: adminId },
    });
    await prisma.projectMember.create({
      data: { projectId: legacyProject.id, userId: "people-outsider", role: "VIEWER" },
    });
    expect((await admin.get(people).expect(200)).body.staff).toContainEqual(
      expect.objectContaining({ id: "people-outsider", projectCount: 1 }),
    );
    const path = `${people}/people-outsider/projects`;
    const response = await admin.get(path).expect(200);
    expect(response.body.projects).toEqual([{
      id: project.id, code: project.code, name: project.name, role: "PARTNERSHIP_MANAGER", siteName: null,
    }]);
    await outsider.get(path).expect(403);
    await admin.get(`${people}/missing-user/projects`).expect(404);
  });

  it("rejects an admin changing their own role or disabling their own account", async () => {
    const change = await admin.patch(`${people}/${adminId}/role`).send({ role: "ops" }).expect(400);
    expect(change.body.error).toMatchObject({ code: "invalid_input", message: expect.stringMatching(/own role/) });
    const disable = await admin.post(`${people}/${adminId}/disable`).send({ reason: "Leaving" }).expect(400);
    expect(disable.body.error).toMatchObject({ code: "invalid_input", message: expect.stringMatching(/own account/) });
    expect(await prisma.user.findUniqueOrThrow({ where: { id: adminId } })).toMatchObject({
      role: "admin", disabledAt: null,
    });
    expect(await prisma.auditLog.count()).toBe(0);
  });

  it("keeps one active admin when two admins try to demote each other", async () => {
    const second = await createLogin("admin", "people-second-admin");
    const otherAdmin = await signedIn(app, second.email);
    // Hold account writes until both requests reach a database lock. This forces overlap
    // while allowing session reads and the last-admin checks to run.
    const responses = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`LOCK TABLE "user" IN SHARE MODE`;
      const changes = Promise.all([
        admin.patch(`${people}/${second.id}/role`).send({ role: "ops" }),
        otherAdmin.patch(`${people}/${adminId}/role`).send({ role: "ops" }),
      ]);
      await vi.waitFor(async () => {
        const [waiting] = await prisma.$queryRaw<{ count: number }[]>`
          SELECT count(*)::int FROM pg_stat_activity
          WHERE datname = current_database() AND wait_event_type = 'Lock'
        `;
        expect(waiting?.count).toBe(2);
      }, { timeout: 2000 });
      return { changes };
    });
    const results = await responses.changes;
    expect(results.map((response) => response.status).sort()).toEqual([200, 409]);
    expect(results.find((response) => response.status === 409)?.body.error).toMatchObject({
      code: "conflict", message: expect.stringMatching(/last active administrator/),
    });
    expect(await prisma.user.count({ where: { role: "admin", disabledAt: null } })).toBe(1);
    expect(await prisma.auditLog.count({ where: { action: "role_change" } })).toBe(1);
  });

  it("revokes all sessions on disable, blocks new sign-ins and allows a new session on enable", async () => {
    const staff = await createLogin("ops", "people-ops");
    const first = await signedIn(app, staff.email);
    const second = await signedIn(app, staff.email);
    await first.get("/api/me").expect(200);
    await second.get("/api/me").expect(200);
    const sessions = { userId: staff.id };
    expect(await prisma.session.count({ where: sessions })).toBe(2);
    const path = `${people}/${staff.id}`;

    await admin.post(`${path}/disable`).send({ reason: "Account suspended" }).expect(200);
    expect(await prisma.session.count({ where: sessions })).toBe(0);
    for (const client of [first, second]) {
      const result = await client.get("/api/me").expect(401);
      expect(result.body.error.code).toBe("unauthenticated");
    }
    const denied = await signIn(app, staff.email).expect(403);
    expect(denied.body.message).toMatch(/suspended/i);
    expect(await prisma.session.count({ where: sessions })).toBe(0);
    const directory = await admin.get(people).expect(200);
    expect(directory.body.staff).toContainEqual(expect.objectContaining({
      id: staff.id, disabledAt: expect.any(String), disabledReason: "Account suspended",
    }));

    await admin.post(`${path}/enable`).expect(200, { id: staff.id, disabledAt: null });
    await first.get("/api/me").expect(401);
    await (await signedIn(app, staff.email)).get("/api/me").expect(200);
    const entries = await prisma.auditLog.findMany({
      where: { actorId: adminId, entityType: "user", entityId: staff.id },
      select: { action: true },
    });
    expect(entries.map((entry) => entry.action).sort()).toEqual(["disable", "enable"]);
  });
});
