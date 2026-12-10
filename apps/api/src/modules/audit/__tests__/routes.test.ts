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

  it("exports all entries matching the selected filters across page boundaries", async () => {
    await prisma.auditLog.createMany({
      data: Array.from({ length: 101 }, (_, index) => ({
        actorId: adminId, entityType: "export-test", entityId: `matching-${index}`,
        action: "disable", createdAt: new Date("2026-08-04T23:59:00Z"), afterJson: { reason: 'Leaving, "for good"' },
      })).concat({
        actorId: adminId, entityType: "export-test", entityId: "excluded-entry",
        action: "disable", createdAt: new Date("2026-08-05T00:00:00Z"), afterJson: { reason: "Out of date" },
      }),
    });
    const path = "/api/audit/export.csv?entityType=export-test&action=disable&from=2026-08-04&to=2026-08-04";
    await outsider.get(path).expect(403);
    await admin.get("/api/audit/export.csv?from=2026-08-05&to=2026-08-04").expect(400);
    const response = await admin.get(path).expect(200).expect("Content-Type", /text\/csv/);
    expect(response.headers["content-disposition"]).toContain("audit-log.csv");
    expect(response.text.match(/"matching-\d+"/g)).toHaveLength(101);
    expect(response.text).not.toContain("excluded-entry");
    expect(response.text).toContain('""reason""');
  });

  it("rejects UPDATE and DELETE in Postgres and keeps the original row", async () => {
    const where = { id: entryId };
    const entry = await prisma.auditLog.findUniqueOrThrow({ where });
    await expect(prisma.auditLog.update({ where, data: { action: "altered" } })).rejects.toThrow(/audit_log is append-only/);
    await expect(prisma.auditLog.delete({ where })).rejects.toThrow(/audit_log is append-only/);
    expect(await prisma.auditLog.findUnique({ where })).toEqual(entry);
  });
});
