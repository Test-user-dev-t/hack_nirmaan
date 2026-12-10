import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createLogin, signedIn, truncateFixtures, type SignedInClient } from "@/__tests__/http-fixtures";
import { createApp } from "@/app";
import { prisma } from "@/lib/db";

const app = createApp();
const adminId = "audit-admin";
const entryId = "audit-entry";

describe("audit log (HTTP and Postgres)", () => {
  let admin: SignedInClient;
  let outsider: SignedInClient;

  beforeAll(async () => {
    await truncateFixtures();
    const adminUser = await createLogin("admin", adminId);
    const outsideUser = await createLogin("partnership", "audit-outsider");
    admin = await signedIn(app, adminUser.email);
    outsider = await signedIn(app, outsideUser.email);
    await prisma.auditLog.create({
      data: { id: entryId, actorId: adminId, entityType: "user", entityId: outsideUser.id, action: "create" },
    });
  });

  afterAll(async () => {
    await truncateFixtures();
    await prisma.$disconnect();
  });

  it("permits read access only to admins and checks access before query validation", async () => {
    await request(app).get("/api/audit").expect(401);
    const forbidden = await outsider.get("/api/audit?limit=0").expect(403);
    expect(forbidden.body.error.code).toBe("forbidden");
    const invalid = await admin.get("/api/audit?limit=0").expect(400);
    expect(invalid.body.error.code).toBe("validation_failed");
    const audit = await admin.get("/api/audit?entityType=user").expect(200);
    expect(audit.body.entries).toMatchObject([{
      id: entryId, actorId: adminId, actorRole: "admin", entityType: "user", action: "create",
    }]);
    await admin.delete(`/api/audit/${entryId}`).expect(404);
  });

  it("rejects UPDATE and DELETE in Postgres and keeps the original row", async () => {
    const where = { id: entryId };
    const entry = await prisma.auditLog.findUniqueOrThrow({ where });
    await expect(prisma.auditLog.update({ where, data: { action: "altered" } })).rejects.toThrow(/audit_log is append-only/);
    await expect(prisma.auditLog.delete({ where })).rejects.toThrow(/audit_log is append-only/);
    expect(await prisma.auditLog.findUnique({ where })).toEqual(entry);
  });
});
