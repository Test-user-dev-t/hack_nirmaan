import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parseDateOnly } from "@nirman/shared";
import { createApp } from "@/app";
import { createLogin, signedIn, truncateFixtures, type SignedInClient } from "@/__tests__/http-fixtures";
import { prisma } from "@/lib/db";
import { today } from "@/modules/projects/today";

const app = createApp({ ...process.env, AUTH_RATE_LIMIT_MAX: "50" });
const projectId = "workflow-project";
const hiddenId = "workflow-hidden";
const partnerId = "workflow-funder";
const grantId = "workflow-grant";
const programId = "workflow-programme";
const managerId = "workflow-manager";
const opsId = "workflow-ops";
const periodStart = parseDateOnly("2026-06-01");
const periodEnd = parseDateOnly("2026-06-30");
const dateOffset = (days: number) => new Date(today().getTime() + days * 86_400_000);

describe("partnership workflow routes", () => {
  let manager: SignedInClient;
  let outsider: SignedInClient;
  let ops: SignedInClient;

  beforeAll(async () => {
    await truncateFixtures();
    const [managerUser, outsiderUser, opsUser] = await Promise.all([
      createLogin("partnership", managerId), createLogin("partnership", "workflow-outsider"), createLogin("ops", opsId),
    ]);
    [manager, outsider, ops] = await Promise.all([
      signedIn(app, managerUser.email), signedIn(app, outsiderUser.email), signedIn(app, opsUser.email),
    ]);
    await prisma.partner.create({ data: {
      id: partnerId, name: "Workflow funder",
      grants: { create: { id: grantId, title: "Workflow grant", totalAmount: 5000, startDate: periodStart } },
    } });
    await prisma.programTemplate.upsert({ where: { id: programId }, update: {}, create: { id: programId, name: "Workflow programme" } });
    for (const id of [projectId, hiddenId]) {
      await prisma.project.create({ data: {
        id, code: id, name: id, startDate: periodStart, endDate: dateOffset(20),
        createdById: managerId, programTemplateId: programId,
        ...(id === projectId ? { members: { create: { userId: managerId, role: "PARTNERSHIP_MANAGER" } } } : {}),
        funding: { create: { grantId, amount: 2000 } },
        kpis: { create: {
          id: `${id}-students`, name: "Students", unit: "students", type: id === projectId ? "OUTPUT" : "OUTCOME", aggregation: "CUMULATIVE",
          commitments: { create: { version: 1, targetValue: 20, deadline: periodEnd, reason: "Initial", changedById: managerId } },
        } },
      } });
    }
    const kind = await prisma.reportKind.upsert({
      where: { key: "PROGRESS" }, update: {}, create: { key: "PROGRESS", label: "Progress report" },
    });
    for (const [id, project, offset, month] of [
      ["ready", projectId, -2, 5], ["overdue", projectId, -1, 6], ["week", projectId, 7, 7],
      ["later", projectId, 8, 8], ["hidden", hiddenId, -1, 6], ["met", projectId, -2, 4],
    ] as const) {
      await prisma.reportDue.create({ data: {
        id, projectId: project, grantId, kindId: kind.id, createdById: managerId,
        periodStart: new Date(Date.UTC(2026, month, 1)), periodEnd: new Date(Date.UTC(2026, month + 1, 0)),
        dueOn: dateOffset(offset),
      } });
    }
    for (const versionNo of [1, 2]) {
      await prisma.reportSnapshot.create({ data: {
        id: `draft-${versionNo}`, projectId, periodStart, periodEnd, versionNo,
        dataJson: {}, templateVersion: "3", pdfBlobKey: `draft-${versionNo}`, generatedById: managerId,
      } });
    }
    await prisma.reportSnapshot.create({ data: {
      id: "issued", projectId, periodStart: parseDateOnly("2026-04-01"), periodEnd: parseDateOnly("2026-05-31"), versionNo: 1,
      dataJson: {}, templateVersion: "3", pdfBlobKey: "issued", generatedById: managerId,
      issue: { create: { issuedById: managerId } },
      messages: { create: { partnerId, authorId: opsId, fromFunder: true, body: "Can you confirm the dates?" } },
    } });
    await prisma.grantInstalment.create({ data: {
      id: "payment", label: "First payment", grantId, amount: 100, dueOn: dateOffset(3), createdById: managerId,
    } });
    await prisma.fundReceipt.createMany({ data: [
      { id: "payment-visible", projectId, grantId, instalmentId: "payment", amount: 60, receivedOn: dateOffset(-1), recordedById: managerId },
      { id: "payment-hidden", projectId: hiddenId, grantId, instalmentId: "payment", amount: 40, receivedOn: dateOffset(-2), recordedById: managerId },
    ] });
    for (const entry of [
      { id: "approved", project: projectId, value: 7, approved: true, age: -20 },
      { id: "pending", project: projectId, value: 10, approved: false, age: -9 },
      { id: "recent", project: projectId, value: 15, approved: false, age: -1 },
      { id: "hidden-update", project: hiddenId, value: 18, approved: false, age: -10 },
    ]) {
      await prisma.submission.create({ data: {
        id: entry.id, projectId: entry.project, periodStart, periodEnd, submittedById: opsId, submittedAt: dateOffset(entry.age),
        kpiValues: { create: { kpiId: `${entry.project}-students`, value: entry.value } },
        ...(entry.approved ? { reviews: { create: { reviewerId: managerId, decision: "APPROVED" } } } : {}),
      } });
    }
  });

  afterAll(async () => {
    await truncateFixtures();
    await prisma.programTemplate.deleteMany({ where: { id: programId } });
    await prisma.$disconnect();
  });

  it("shows deadlines in the right groups, with the latest exact-period draft and scoped project access", async () => {
    const result = await manager.get("/api/reports/dues").expect(200);
    expect(result.body.dues).toMatchObject([
      { id: "ready", group: "ready", daysUntilDue: -2, draft: { id: "draft-2", versionNo: 2 } },
      { id: "overdue", group: "overdue", draft: null },
      { id: "week", group: "dueSoon", daysUntilDue: 7 },
      { id: "later", group: "upcoming", daysUntilDue: 8 },
    ]);
    expect((await outsider.get("/api/reports/dues").expect(200)).body.dues).toEqual([]);
    await ops.get("/api/reports/dues").expect(403);
  });

  it("shows payment and issued history and clears the waiting question after one reply", async () => {
    const path = `/api/partners/${partnerId}/timeline`;
    const result = await manager.get(path).expect(200);
    expect(result.body.receipts).toMatchObject([{ id: "payment-visible", amount: "60.00" }]);
    expect(result.body.instalments).toMatchObject([{ id: "payment", status: "received" }]);
    expect(result.body.dues).toEqual(expect.arrayContaining([expect.objectContaining({ id: "met", group: "closed" })]));
    expect(result.body.issued).toMatchObject([{ id: "issued", waitingSince: expect.any(String) }]);
    const outside = await outsider.get(path).expect(200);
    expect(outside.body).toMatchObject({ dues: [], issued: [], receipts: [] });
    await outsider.post("/api/reports/issued/replies").send({ partnerId, body: "Answer" }).expect(403);
    await manager.post("/api/reports/issued/replies").send({ partnerId, body: "Answer" }).expect(201);
    expect((await manager.get(path).expect(200)).body.issued).toMatchObject([{ id: "issued", waitingSince: null }]);
  });

  it("filters final reviews before pagination and compares with the approved KPI on the same scope", async () => {
    const queue = await manager.get("/api/reviews/queue").query({ limit: 1, project: projectId, programme: programId, age: "week" }).expect(200);
    expect(queue.body).toMatchObject({ page: { total: 1, nextCursor: null }, queue: [{ submissionId: "pending" }] });
    expect(queue.body.projects).toMatchObject([{ id: projectId, programTemplate: { id: programId } }]);
    expect((await outsider.get(`/api/reviews/queue?project=${projectId}`).expect(200)).body.queue).toEqual([]);
    const comparison = await manager.get("/api/reviews/pending/comparison").expect(200);
    expect(comparison.body.compared).toMatchObject([{ value: "10", previous: "7", change: "up", difference: 3 }]);
    await outsider.get("/api/reviews/pending/comparison").expect(404);
    await ops.get("/api/reviews/pending/comparison").expect(403);
  });

  it("rolls up approved values and targets by KPI type within project access", async () => {
    const path = `/api/programs/${programId}/rollup`;
    const result = await manager.get(path).expect(200);
    expect(result.body.kpis).toMatchObject([{ name: "Students", type: "OUTPUT", achieved: "7", target: "20", projectCount: 1 }]);
    expect((await outsider.get(path).expect(200)).body.kpis).toEqual([]);
  });
});
