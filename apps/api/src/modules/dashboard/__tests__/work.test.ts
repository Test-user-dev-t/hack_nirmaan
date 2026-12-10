import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { parseDateOnly } from "@nirman/shared";
import { createLogin, signedIn, truncateFixtures, type SignedInClient } from "@/__tests__/http-fixtures";
import { createApp } from "@/app";
import { prisma } from "@/lib/db";
import { getDashboardWork } from "../work";

vi.mock("@/modules/storage/blob", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/modules/storage/blob")>(),
  createReadSasUrl: vi.fn(async (key: string) => ({ url: `https://storage.example.test/private/${key}?sp=r` })),
}));

const path = "/api/dashboard/work";
const app = createApp({ ...process.env, AUTH_RATE_LIMIT_MAX: "100" });
const old = parseDateOnly("2026-01-01");
const periodEnd = parseDateOnly("2026-01-31");
const asOf = parseDateOnly("2026-03-01");

describe("dashboard work routes (real Postgres)", () => {
  let partnership: SignedInClient;
  let outsider: SignedInClient;
  let ops: SignedInClient;
  let admin: SignedInClient;
  let donor: SignedInClient;

  beforeAll(async () => {
    await truncateFixtures();
    const [manager, outside, operator, systemAdmin, funder, coordinator] = await Promise.all([
      createLogin("partnership", "work-manager"),
      createLogin("partnership", "work-outsider"),
      createLogin("ops", "work-operator"),
      createLogin("admin", "work-admin"),
      createLogin("donor", "work-funder"),
      createLogin("field", "work-field"),
    ]);
    const reportKind = await prisma.reportKind.create({ data: { key: "v1-work-test", label: "Progress report" } });
    for (const projectId of ["work-local", "work-foreign"]) {
      const local = projectId === "work-local";
      const memberRows = local ? [
        { userId: manager.id, role: "PARTNERSHIP_MANAGER" as const },
        { userId: operator.id, role: "OPS_MANAGER" as const },
        { userId: outside.id, role: "VIEWER" as const },
      ] : [];
      await prisma.project.create({
        data: {
          id: projectId, code: projectId, name: projectId, startDate: old, endDate: asOf,
          createdById: systemAdmin.id, status: "ACTIVE", members: { create: memberRows },
          sites: { create: { id: `${projectId}-site`, name: `${projectId} school` } },
          reportDues: { create: {
            id: `${projectId}-due`, periodStart: old, periodEnd, dueOn: periodEnd,
            kindId: reportKind.id, createdById: manager.id,
          } },
        },
      });
      const update = { projectId, periodStart: old, periodEnd, submittedAt: periodEnd };
      await prisma.submission.createMany({
        data: [
          { ...update, id: `${projectId}-review`, submittedById: operator.id },
          { ...update, id: `${projectId}-check`, submittedById: coordinator.id },
          { ...update, id: `${projectId}-own-review`, submittedById: manager.id },
        ],
      });
      const bill = { projectId, description: "[Materials] Books", amount: 500, spentOn: old };
      await prisma.expenseEntry.createMany({
        data: [
          { ...bill, id: `${projectId}-expense`, documentBlobKey: `${projectId}.pdf`, recordedById: operator.id },
          { ...bill, id: `${projectId}-own-expense`, recordedById: manager.id },
          { ...bill, id: `${projectId}-pending-field-expense`, recordedById: coordinator.id, submissionId: `${projectId}-check` },
        ],
      });
    }

    [partnership, outsider, ops, admin, donor] = await Promise.all(
      [manager, outside, operator, systemAdmin, funder].map(({ email }) => signedIn(app, email)),
    );
  });

  afterAll(async () => {
    await truncateFixtures();
    await prisma.reportKind.deleteMany({ where: { key: "v1-work-test" } });
    await prisma.$disconnect();
  });

  it("returns role-appropriate totals and exact previews within project access", async () => {
    const response = await partnership.get(path).expect(200);
    expect(response.body).toMatchObject({
      counts: { reviews: 1, checks: 1, expenses: 1 },
      totals: { reports: 1, sites: 1 },
      reviews: [{ submissionId: "work-local-review" }],
      checks: [{ submissionId: "work-local-check", escalated: true }],
      expenses: [{ id: "work-local-expense", category: "Materials" }],
      reports: [{ id: "work-local-due" }],
      sites: [{ id: "work-local-site" }],
      updates: [],
    });
    expect(JSON.stringify(response.body)).not.toContain("work-foreign");

    const operations = await ops.get(path).expect(200);
    expect(operations.body).toMatchObject({
      counts: { reviews: null, checks: 1, expenses: null },
      reports: [], reviews: [], expenses: [],
      sites: [{ id: "work-local-site" }],
    });
    expect(JSON.stringify(operations.body)).not.toContain("work-foreign");

    const oversight = await admin.get(path).expect(200);
    expect(oversight.body.totals).toEqual({ reports: 2, sites: 2 });
    expect(oversight.body.counts).toEqual({ reviews: 4, checks: 2, expenses: 4 });
  });

  it("excludes work for a user outside both projects, even with a legacy viewer row", async () => {
    const response = await outsider.get(path).expect(200);
    expect(response.body).toEqual({
      counts: { reviews: 0, checks: 0, expenses: 0 },
      totals: { reports: 0, sites: 0 },
      reviews: [], checks: [], expenses: [], reports: [], sites: [], updates: [],
    });
  });

  it("checks the session and role before input and returns lightweight counts", async () => {
    await request(app).get(path).query({ countsOnly: "invalid" }).expect(401);
    await donor.get(path).query({ countsOnly: "invalid" }).expect(403);
    await partnership.get(path).query({ countsOnly: "invalid" }).expect(400);
    const response = await partnership.get(path).query({ countsOnly: "true" }).expect(200);
    expect(response.body).toEqual({ counts: { reviews: 1, checks: 1, expenses: 1 } });
  });

  it("opens only the attached bill for an eligible staff member of the project", async () => {
    const bill = `${path.replace("/work", "")}/projects/work-local/expenses/work-local-expense/bill`;
    const preview = await partnership.get(bill).expect(302);
    expect(preview.headers.location).toBe("https://storage.example.test/private/work-local.pdf?sp=r");
    expect(preview.headers["cache-control"]).toBe("private, no-store");
    await request(app).get(bill).expect(401);
    await ops.get(bill).expect(403);
    await outsider.get(bill).query({ unexpected: true }).expect(403);
    await partnership.get(bill.replace("/expenses/work-local", "/expenses/work-foreign")).expect(404);
    await partnership.get(bill.replace("work-local-expense", "work-local-own-expense")).expect(404);
  });

  it("removes an obligation when an issued snapshot covers its period", async () => {
    const projectId = "work-local";
    const snapshot = await prisma.reportSnapshot.create({ data: {
      projectId, periodStart: old, periodEnd, versionNo: 1, dataJson: {},
      templateVersion: "test", pdfBlobKey: "test.pdf", generatedById: "work-admin",
    } });
    const user = await prisma.user.findUniqueOrThrow({ where: { id: "work-manager" } });
    expect(await getDashboardWork({ ...user, role: "partnership" }, false, asOf))
      .toMatchObject({ totals: { reports: 1 } });
    await prisma.reportIssue.create({ data: { snapshotId: snapshot.id, issuedById: "work-admin" } });
    expect((await partnership.get(path).expect(200)).body).toMatchObject({ totals: { reports: 0 }, reports: [] });
  });

  it("keeps an approved field bill in the queue until its correction is approved", async () => {
    const projectId = "work-local";
    const originalId = "work-local-check";
    const correctionId = "work-field-correction";
    await prisma.review.create({ data: {
      submissionId: originalId, decision: "APPROVED", reviewerId: "work-admin",
    } });
    await prisma.submission.create({ data: {
      id: correctionId, projectId, periodStart: old, periodEnd, submittedById: "work-field",
      supersedesId: originalId,
      expenses: { create: {
        id: "work-field-correction-bill", projectId, description: "Books, corrected",
        amount: 400, spentOn: old, recordedById: "work-field",
      } },
    } });

    expect((await partnership.get(path).expect(200)).body).toMatchObject({ counts: { expenses: 2 } });
    await prisma.review.create({ data: {
      submissionId: correctionId, decision: "APPROVED", reviewerId: "work-admin",
    } });
    const response = await partnership.get(path).expect(200);
    expect(response.body.counts.expenses).toBe(2);
    expect(response.body.expenses).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "work-field-correction-bill" }),
    ]));
    expect(JSON.stringify(response.body.expenses)).not.toContain("work-local-pending-field-expense");
  });

});
