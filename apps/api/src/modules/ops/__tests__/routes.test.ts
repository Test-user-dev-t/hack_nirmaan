import { hashPassword } from "better-auth/crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { parseDateOnly, type Role } from "@nirman/shared";
import { createApp } from "@/app";
import { prisma } from "@/lib/db";
import { createReadSasUrl, createUploadSasUrl, inspectUploadedBlob } from "@/modules/storage/blob";

vi.mock("@/modules/storage/blob", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/modules/storage/blob")>(),
  createUploadSasUrl: vi.fn(),
  createReadSasUrl: vi.fn(),
  inspectUploadedBlob: vi.fn(),
}));

const app = createApp();
const origin = process.env.BETTER_AUTH_URL || "http://localhost:3000";
const password = "OperationsTest123!";
const projectId = "ops-work-project";
const otherProjectId = "ops-work-other-project";
const expensePath = `/api/projects/${projectId}/money/expenses`;
const billPath = `${expensePath}/bill-upload`;
const ops = { id: "ops-work-member", name: "Operations", role: "ops" as Role, email: "ops-work@example.test" };
const outsider = { id: "ops-work-outsider", name: "Other Ops", role: "ops" as Role, email: "ops-out@example.test" };
const partnership = { id: "ops-work-partner", name: "Finance Checker", role: "partnership" as Role, email: "ops-partner@example.test" };
const field = { id: "ops-work-field", name: "Site coordinator", role: "field" as Role, email: "ops-field@example.test" };

async function signIn(email: string) {
  const response = await request(app).post("/api/auth/sign-in/email").set("Origin", origin).send({ email, password }).expect(200);
  const cookies = response.headers["set-cookie"] as unknown as string[];
  return cookies.map((cookie) => cookie.split(";")[0]).join("; ");
}

const clear = () => prisma.$executeRawUnsafe('TRUNCATE TABLE "partner", "user" RESTART IDENTITY CASCADE');

describe("operations work and expense bills (real Postgres)", () => {
  let memberCookie: string;
  let outsiderCookie: string;
  let reviewerCookie: string;

  beforeAll(async () => {
    await clear();
    const users = [ops, outsider, partnership, field];
    await prisma.user.createMany({ data: users.map((user) => ({ ...user, emailVerified: true })) });
    const hash = await hashPassword(password);
    await prisma.account.createMany({ data: users.map(({ id }) => ({
      id, accountId: id, providerId: "credential", userId: id, password: hash,
    })) });
    const startDate = parseDateOnly("2025-01-01");
    const endDate = parseDateOnly("2099-12-31");
    await prisma.project.createMany({ data: [
      { id: projectId, code: "OPS-WORK", name: "Member project", status: "ACTIVE", startDate, endDate, createdById: ops.id },
      { id: otherProjectId, code: "OPS-OTHER", name: "Other project", status: "ACTIVE", startDate, endDate, createdById: outsider.id },
    ] });
    await prisma.site.createMany({ data: [
      { id: "ops-school", name: "School", projectId },
      { id: "ops-other-site", name: "Unassigned school", projectId },
    ] });
    await prisma.projectMember.createMany({ data: [
      { projectId, userId: ops.id, role: "OPS_MANAGER" },
      { projectId, userId: partnership.id, role: "PARTNERSHIP_MANAGER" },
      { projectId, userId: field.id, role: "FIELD", siteId: "ops-school" },
      { projectId: otherProjectId, userId: outsider.id, role: "OPS_MANAGER" },
    ] });
    await prisma.milestone.createMany({ data: [
      { id: "ops-overdue", projectId, title: "Late milestone", targetDate: startDate },
      { id: "ops-next", projectId, title: "Next milestone", targetDate: endDate },
      { id: "ops-done", projectId, title: "Completed milestone", targetDate: startDate },
    ] });
    await prisma.activity.createMany({ data: [
      { id: "ops-overdue-activity", title: "Late activity", milestoneId: "ops-overdue", dueDate: startDate },
      { id: "ops-done-activity", title: "Done activity", milestoneId: "ops-done", dueDate: startDate },
      { id: "ops-archived-activity", title: "Archived activity", milestoneId: "ops-next", dueDate: startDate, archivedAt: startDate },
    ] });
    await prisma.submission.create({ data: {
      id: "ops-approved", projectId, periodStart: startDate, periodEnd: startDate, submittedById: ops.id,
      activityStates: { create: { activityId: "ops-done-activity", state: "COMPLETED" } },
      reviews: { create: { reviewerId: partnership.id, decision: "APPROVED" } },
    } });
    await prisma.submission.create({ data: {
      id: "ops-field-update", projectId, periodStart: startDate, periodEnd: startDate, submittedById: field.id, siteId: "ops-school",
      activityStates: { create: { activityId: "ops-overdue-activity", state: "COMPLETED" } },
    } });
    await prisma.comment.create({ data: {
      id: "ops-blocker", projectId, authorId: field.id, siteId: "ops-school", body: "Awaiting projector repair", isBlocker: true,
    } });
    await prisma.expenseCategory.upsert({ where: { name: "Other" }, update: {}, create: { name: "Other" } });
    [memberCookie, outsiderCookie, reviewerCookie] = await Promise.all([ops, outsider, partnership].map((user) => signIn(user.email)));
  });

  afterAll(async () => {
    await clear();
    await prisma.$disconnect();
  });

  it("lists only accessible work and uses approved activity states for deadlines", async () => {
    const result = await request(app).get("/api/ops/work").set("Cookie", memberCookie).expect(200);
    expect(result.body.projects).toHaveLength(1);
    expect(result.body.projects[0]).toMatchObject({
      projectId,
      blockers: [{ id: "ops-blocker", fromField: true }],
      unassignedSites: [{ id: "ops-other-site" }],
      overdueMilestones: [{ id: "ops-overdue" }],
      overdueActivities: [{ id: "ops-overdue-activity" }],
    });
    const other = await request(app).get("/api/ops/work").set("Cookie", outsiderCookie).expect(200);
    expect(other.body.projects).toMatchObject([{ projectId: otherProjectId, blockers: [] }]);
    const detail = await request(app).get(`/api/ops/projects/${projectId}`).set("Cookie", memberCookie).expect(200);
    expect(detail.body).toMatchObject({
      health: "overdue", nextMilestone: { id: "ops-next" }, completedMilestones: ["ops-done"], firstChecks: 1,
      recentUpdates: expect.arrayContaining([expect.objectContaining({ id: "ops-approved", state: "approved" })]),
    });
    await request(app).get(`/api/ops/projects/${projectId}`).set("Cookie", outsiderCookie).expect(403);
    await request(app).get("/api/ops/work").expect(401);
  });

  it("attaches a bill once, scopes read access, and preserves the expense and bill on correction", async () => {
    const bytes = Buffer.from("%PDF-1.7\n");
    const upload = { contentType: "application/pdf", sizeBytes: bytes.length };
    const expense = { category: "Other", description: "Printer repair", amount: "50", spentOn: "2025-05-03" };
    const expiresAt = new Date().toISOString();
    vi.mocked(createUploadSasUrl).mockResolvedValue({ url: "https://storage.example.test/upload", expiresAt });
    vi.mocked(createReadSasUrl).mockResolvedValue({ url: "https://storage.example.test/read", expiresAt });
    vi.mocked(inspectUploadedBlob).mockResolvedValue({
      contentLength: upload.sizeBytes, contentType: upload.contentType, headerBytes: bytes,
      etag: '"receipt"', lastModified: new Date(),
    });
    await request(app).post(billPath).set("Cookie", outsiderCookie).send({ contentType: "bad" }).expect(403);
    await request(app).post(billPath).set("Cookie", reviewerCookie).send(upload).expect(403);
    const issued = await request(app).post(billPath).set("Cookie", memberCookie).send(upload).expect(201);
    const billBlobName: string = issued.body.blobName;
    expect(issued.body.uploadUrl).toBe("https://storage.example.test/upload");
    const input = { ...expense, billBlobName };
    await request(app).post(expensePath).set("Cookie", outsiderCookie).send(input).expect(403);
    const created = await request(app).post(expensePath).set("Cookie", memberCookie).send(input).expect(201);
    const id: string = created.body.id;
    await request(app).post(expensePath).set("Cookie", memberCookie).send(input).expect(400);
    await request(app).get(`${expensePath}/${id}/bill`).set("Cookie", outsiderCookie).expect(403);
    await request(app).get(`${expensePath}/${id}/bill`).set("Cookie", reviewerCookie)
      .expect(302).expect("Location", "https://storage.example.test/read");
    await request(app).post(`${expensePath}/${id}/checks`).set("Cookie", reviewerCookie)
      .send({ decision: "QUERIED", note: "Please check the amount" }).expect(201);
    const result = await request(app).get("/api/ops/work").set("Cookie", memberCookie).expect(200);
    expect(result.body.projects[0].queriedExpenses).toMatchObject([{ id, title: expense.description, note: "Please check the amount" }]);
    await request(app).post(expensePath).set("Cookie", memberCookie)
      .send({ ...input, amount: "0", supersedesId: id }).expect(400);
    const correction = await request(app).post(expensePath).set("Cookie", memberCookie)
      .send({ ...expense, amount: "55", supersedesId: id }).expect(201);
    const rows = await prisma.expenseEntry.findMany({ where: { id: { in: [id, correction.body.id] } } });
    expect(rows.find((row) => row.id === id)?.amount.toString()).toBe("50");
    expect(rows.find((row) => row.id === correction.body.id)).toMatchObject({ supersedesId: id, documentBlobKey: billBlobName });
    const after = await request(app).get("/api/ops/work").set("Cookie", memberCookie).expect(200);
    expect(after.body.projects[0].queriedExpenses).toEqual([]);
  });
});
