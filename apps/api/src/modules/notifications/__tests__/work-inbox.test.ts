import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createLogin, signedIn, truncateFixtures, type SignedInClient } from "@/__tests__/http-fixtures";
import { createApp } from "@/app";
import { prisma } from "@/lib/db";
import { createReadSasUrl } from "@/modules/storage/blob";

vi.mock("@/modules/storage/blob", { spy: true });

const app = createApp();
const admin = "v6-admin";
const member = "v6-member";
const outsider = "v6-outsider";
const project = "v6-project";
const other = "v6-private";
const start = new Date("2026-01-01");
const due = new Date("2026-12-25");

describe("staff calendar and expense inbox (HTTP and Postgres)", () => {
  let manager: SignedInClient;
  let nonMember: SignedInClient;

  beforeAll(async () => {
    await truncateFixtures();
    const [staff, outside] = await Promise.all([
      createLogin("partnership", member), createLogin("partnership", outsider), createLogin("admin", admin),
    ]);
    [manager, nonMember] = await Promise.all([signedIn(app, staff.email), signedIn(app, outside.email)]);
    await prisma.project.createMany({
      data: [project, other].map((id) => ({ id, code: id.toUpperCase(), name: id, startDate: start, endDate: due, createdById: admin })),
    });
    await prisma.projectMember.create({ data: { projectId: project, userId: member, role: "PARTNERSHIP_MANAGER" } });
    const milestone = await prisma.milestone.create({ data: { projectId: project, title: "Milestone", targetDate: due } });
    await prisma.activity.createMany({
      data: [
        { milestoneId: milestone.id, title: "Dated activity", dueDate: due },
        { milestoneId: milestone.id, title: "Archived activity", dueDate: due, archivedAt: start },
        { milestoneId: milestone.id, title: "Undated activity" },
      ],
    });
    const kind = await prisma.reportKind.create({ data: { key: "v6-report", label: "Quarterly summary" } });
    await prisma.reportDue.create({
      data: { projectId: project, kindId: kind.id, periodStart: start, periodEnd: start, dueOn: due, createdById: admin },
    });
    const partner = await prisma.partner.create({ data: { name: "V6 sponsor" } });
    const grant = await prisma.donorGrant.create({ data: { title: "Shared grant", partnerId: partner.id, totalAmount: 600, startDate: start } });
    await prisma.projectFunding.createMany({
      data: [project, other].map((projectId) => ({ projectId, grantId: grant.id, amount: 300 })),
    });
    await prisma.grantInstalment.createMany({
      data: [
        { grantId: grant.id, label: "First payment", dueOn: start, amount: 100, createdById: admin },
        { grantId: grant.id, label: "Second payment", dueOn: due, amount: 200, createdById: admin },
        { grantId: grant.id, label: "Cancelled payment", dueOn: due, amount: 100, createdById: admin, cancelledAt: start },
      ],
    });
    await prisma.expenseEntry.createMany({
      data: [
        { id: "check-this", projectId: project, recordedById: admin, documentBlobKey: "bills/v6.pdf" },
        { id: "own-expense", projectId: project, recordedById: member },
        { id: "private-expense", projectId: other, recordedById: admin },
      ].map((expense) => ({ ...expense, amount: 50, description: "Materials", spentOn: start })),
    });
  });

  afterAll(async () => {
    await prisma.reportDue.deleteMany({ where: { projectId: project } });
    await prisma.reportKind.deleteMany({ where: { key: "v6-report" } });
    await truncateFixtures();
    await prisma.$disconnect();
  });

  it("includes four event types and only reachable project labels on a shared grant", async () => {
    const base = "/api/notifications/calendar";
    await request(app).get(base).expect(401);
    const response = await manager.get(`${base}/${project}`).expect(200);
    expect(response.body).toMatchObject({
      projects: [{ id: project }],
      milestones: [{ title: "Milestone", date: "2026-12-25" }],
      activities: [{ title: "Dated activity", date: "2026-12-25" }],
      reportDues: [{ kindLabel: "Quarterly summary", dueOn: "2026-12-25" }],
      instalments: expect.arrayContaining([
        expect.objectContaining({ label: "First payment", status: "overdue", projectIds: [project] }),
        expect.objectContaining({ label: "Second payment", projectIds: [project] }),
      ]),
    });
    expect(response.body.instalments).toHaveLength(2);
    expect((await nonMember.get(base).expect(200)).body).toMatchObject({ projects: [], milestones: [], activities: [], reportDues: [], instalments: [] });
    await nonMember.get(`${base}/${project}`).expect(403);
  });

  it("lists bills for the checker and scopes the attachment to its project", async () => {
    const queue = "/api/notifications/expense-queue";
    expect((await manager.get(queue).expect(200)).body).toMatchObject({
      queue: [{ expenseId: "check-this", projectId: project, hasBill: true }], page: { total: 1 },
    });
    expect((await nonMember.get(queue).expect(200)).body.queue).toEqual([]);

    const path = `/api/notifications/expense-bill/${project}/check-this`;
    await nonMember.get(path).expect(403);
    const sign = vi.mocked(createReadSasUrl).mockResolvedValueOnce({ url: "https://example.org/bills/v6.pdf", expiresAt: due.toISOString() });
    expect((await manager.get(path).expect(200)).body.url).toBe("https://example.org/bills/v6.pdf");
    expect(sign).toHaveBeenCalledWith("bills/v6.pdf");
    await manager.get(`/api/notifications/expense-bill/${project}/private-expense`).expect(404);
  });
});
