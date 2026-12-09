import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { parseDateOnly, type Role } from "@nirman/shared";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "@/app";
import { prisma } from "@/lib/db";
import { today } from "@/modules/projects/today";

const app = createApp();
const roles = { admin: "admin", ops: "ops", outsider: "ops", partnership: "partnership", field: "field" } as const;
type User = keyof typeof roles;
const cookies = new Map<User, string>();
const projectId = "budget-project";
const otherProjectId = "budget-other-project";
const milestoneId = "budget-milestone";
const activityId = "budget-line-1";
const anotherActivityId = "budget-line-2";
const otherActivityId = "budget-line-other-project";
const budgetUrl = `/api/projects/${projectId}/budget`;
const moneyUrl = `/api/projects/${projectId}/money`;
const expenseUrl = `${moneyUrl}/expenses`;
const planUrl = `${budgetUrl}/activities/${activityId}`;
const flagsUrl = "/api/oversight/flags";
const start = parseDateOnly("2026-01-01");
const end = parseDateOnly("2026-12-31");
const expense = { activityId, amount: "79.99", category: "Training", description: "Training supplies", spentOn: "2026-01-15" };
const userId = (user: User) => `budget-${user}`;
const get = (user: User, path: string) => request(app).get(path).set("Cookie", cookies.get(user)!);
const post = (user: User, path: string, body: object) => request(app).post(path).set("Cookie", cookies.get(user)!).send(body);
const patch = (user: User, path: string, body: object) => request(app).patch(path).set("Cookie", cookies.get(user)!).send(body);

async function reset() {
  await prisma.$executeRaw`TRUNCATE TABLE "partner", "user" RESTART IDENTITY CASCADE`;
}

beforeAll(async () => {
  await reset();
  const password = "BudgetTests-123";
  const digest = await hashPassword(password);
  for (const [user, role] of Object.entries(roles) as [User, Role][]) {
    const id = userId(user);
    const email = `${id}@example.org`;
    await prisma.user.create({
      data: {
        id, role, email, name: user, emailVerified: true,
        accounts: { create: { id: randomUUID(), accountId: id, providerId: "credential", password: digest } },
      },
    });
    const login = await request(app).post("/api/auth/sign-in/email")
      .set("Origin", process.env.BETTER_AUTH_URL ?? "http://localhost:3000").send({ email, password }).expect(200);
    const headers: unknown = login.headers["set-cookie"];
    const sessionCookie = Array.isArray(headers) ? headers.find(
      (row): row is string => typeof row === "string" && row.includes("better-auth.session_token=")
    ) : undefined;
    expect(sessionCookie).toBeDefined();
    cookies.set(user, sessionCookie!.split(";")[0]!);
  }
  await prisma.project.createMany({
    data: [
      { id: projectId, code: projectId, name: "Budget project", startDate: start, endDate: end, createdById: userId("admin") },
      { id: otherProjectId, code: otherProjectId, name: "Other budget project", startDate: start, endDate: end, createdById: userId("admin") },
    ],
  });
  await prisma.projectMember.createMany({ data: [
    { projectId, userId: userId("ops"), role: "OPS_MANAGER" },
    { projectId, userId: userId("partnership"), role: "PARTNERSHIP_MANAGER" },
    { projectId: otherProjectId, userId: userId("outsider"), role: "OPS_MANAGER" },
  ] });
  await prisma.milestone.create({
    data: { id: milestoneId, projectId, title: "Training", targetDate: end, activities: { create: [
      { id: activityId, title: "Session 1", dueDate: end },
      { id: anotherActivityId, title: "Session 2", dueDate: end, budgetAmount: "50.00" },
    ] } },
  });
  await prisma.milestone.create({
    data: { id: "other-budget-milestone", projectId: otherProjectId, title: "Other", targetDate: end, activities: {
      create: { id: otherActivityId, title: "Unrelated line item", budgetAmount: "100.00", dueDate: end },
    } },
  });
}, 15_000);

afterAll(async () => {
  await reset();
  await prisma.$disconnect();
});

describe("project budget and admin oversight on Postgres", () => {
  it("scopes spending and budget plans to the project and keeps corrections in their line item", async () => {
    await get("outsider", budgetUrl).expect(403);
    await get("field", budgetUrl).expect(403);
    await patch("outsider", planUrl, { budgetAmount: "100" }).expect(403);
    await patch("admin", planUrl, { budgetAmount: "100" }).expect(403);
    await patch("ops", planUrl, { startDate: "2027-01-01" }).expect(400);
    await patch("ops", planUrl, { budgetAmount: "100.001" }).expect(400);
    await patch("ops", `${budgetUrl}/activities/${otherActivityId}`, { budgetAmount: "100" }).expect(404);
    expect((await patch("ops", planUrl, { startDate: "2026-01-15", budgetAmount: "100" }).expect(200)).body)
      .toEqual({ activityId, startDate: "2026-01-15", budgetAmount: "100.00" });
    expect((await patch("ops", planUrl, { startDate: null }).expect(200)).body)
      .toEqual({ activityId, startDate: null, budgetAmount: "100.00" });

    await post("outsider", expenseUrl, expense).expect(403);
    await post("partnership", expenseUrl, expense).expect(403);
    await post("ops", expenseUrl, { ...expense, activityId: otherActivityId }).expect(400);
    await post("ops", expenseUrl, { ...expense, milestoneId: "other-budget-milestone" }).expect(400);
    const { body: original } = await post("ops", expenseUrl, expense).expect(201);
    expect((await get("ops", budgetUrl).expect(200)).body.milestones[0].lineItems[0].status).toBe("ON_TRACK");
    const { body: corrected } = await post("ops", expenseUrl, { ...expense, activityId: undefined, supersedesId: original.id, amount: "80" }).expect(201);
    await post("ops", expenseUrl, { ...expense, activityId: undefined, milestoneId, amount: "25.05" }).expect(201);
    const rows = await get("ops", moneyUrl).expect(200);
    expect(rows.body.expenses).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: original.id, supersededById: corrected.id, activityId, milestoneId }),
      expect.objectContaining({ id: corrected.id, activityId, milestoneId, amount: "80.00" }),
    ]));
    const budget = await get("ops", budgetUrl).expect(200);
    expect((await get("admin", budgetUrl).expect(200)).body).toEqual(budget.body);
    expect(budget.body).toMatchObject({
      projectId, currency: "INR", milestones: [{
        milestoneId, budgetAmount: "150.00", spentAmount: "105.05", lineItems: [
          { activityId, budgetAmount: "100.00", spentAmount: "80.00", status: "WARNING" },
          { activityId: anotherActivityId, spentAmount: "0.00", status: "ON_TRACK" },
        ],
      }],
    });
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { entityId: corrected.id, action: "correct" } });
    expect(audit.afterJson).toMatchObject({ activityId, milestoneId });
  });

  it("flags current evidence gaps, queries, thresholds, overdue reports and three requests in 90 days", async () => {
    await request(app).get(flagsUrl).expect(401);
    await get("ops", flagsUrl).expect(403);
    await get("outsider", flagsUrl).expect(403);
    await get("partnership", `${flagsUrl}?extra=1`).expect(403);
    await get("admin", `${flagsUrl}?extra=1`).expect(400);
    await post("admin", flagsUrl, {}).expect(404);

    // Keep this fixture independent of the other test and its project.
    await prisma.activity.update({ where: { id: otherActivityId }, data: { budgetAmount: "100" } });
    const owner = userId("outsider");
    const spentOn = parseDateOnly("2026-01-15");
    const recorded = { projectId: otherProjectId, activityId: otherActivityId, spentOn, description: "Training", recordedById: owner };
    const stale = await prisma.expenseEntry.create({ data: { ...recorded, amount: "50.00" } });
    const billed = await prisma.expenseEntry.create({
      data: { ...recorded, amount: "80.00", supersedesId: stale.id, documentBlobKey: "bills/session-1.pdf" },
    });
    const unbilled = await prisma.expenseEntry.create({ data: { ...recorded, amount: "20.00" } });
    await prisma.expenseCheck.createMany({ data: [
      { expenseId: stale.id, checkerId: userId("admin"), decision: "QUERIED", note: "Old expense" },
      { expenseId: billed.id, checkerId: userId("admin"), decision: "QUERIED", note: "Need a clearer bill" },
    ] });

    const now = new Date();
    await prisma.changeRequest.createMany({ data: [1, 45, 89, 92].map((age) => ({
      projectId: otherProjectId, raisedById: owner, kind: "OTHER", reason: "Plan updated",
      createdAt: new Date(now.getTime() - age * 86_400_000),
    })) });
    const kind = await prisma.reportKind.findFirstOrThrow();
    const due = {
      projectId: otherProjectId, kindId: kind.id, createdById: owner,
      periodStart: start, periodEnd: parseDateOnly("2026-01-31"), dueOn: parseDateOnly("2026-02-10"),
    };
    const overdue = await prisma.reportDue.create({ data: due });
    await prisma.reportDue.create({ data: { ...due, cancelledAt: now, cancelledById: owner, cancelReason: "Cancelled" } });
    const met = await prisma.reportDue.create({ data: { ...due, periodStart: parseDateOnly("2025-01-01"), periodEnd: parseDateOnly("2025-12-31") } });
    await prisma.reportDue.create({ data: { ...due, dueOn: today() } });
    await prisma.reportSnapshot.create({ data: {
      projectId: otherProjectId, periodStart: met.periodStart, periodEnd: met.periodEnd,
      versionNo: 1, dataJson: {}, templateVersion: "1", pdfBlobKey: "report.pdf", generatedById: owner,
      issue: { create: { issuedById: owner } },
    } });

    const res = await get("admin", flagsUrl).expect(200);
    const flags = res.body.flags.filter((row: { projectId: string }) => row.projectId === otherProjectId);
    expect(flags).toHaveLength(5);
    expect(flags).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: "BUDGET_OVERRUN", lineItem: expect.objectContaining({ activityId: otherActivityId, spentAmount: "100.00" }) }),
      expect.objectContaining({ kind: "QUERIED_EXPENSE", expenseId: billed.id }),
      expect.objectContaining({ kind: "SPEND_WITHOUT_EVIDENCE", expenseId: unbilled.id }),
      expect.objectContaining({ kind: "REPEATED_CHANGE_REQUESTS", count: 3 }),
      expect.objectContaining({ kind: "OVERDUE_REPORT", reportDueId: overdue.id }),
    ]));
  });
});
