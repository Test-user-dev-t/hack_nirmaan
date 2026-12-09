import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { parseDateOnly, type CalendarItem, type Role } from "@nirman/shared";
import { createApp } from "@/app";
import { prisma } from "@/lib/db";

const app = createApp();
const origin = process.env.BETTER_AUTH_URL || "http://localhost:3000";
const password = "WorkflowTest123!";
const projectId = "workflow-pune";
const otherProjectId = "workflow-nagpur";
const siteId = "workflow-site";
const otherSiteId = "workflow-other-site";
const milestoneId = "workflow-milestone";
const otherMilestoneId = "workflow-other-milestone";
const activityId = "workflow-activity";
const date = "2030-02-20";
const dateBefore = parseDateOnly("2030-02-15");
const dateAfter = parseDateOnly("2030-02-25");

const roles = {
  admin: "admin",
  admin2: "admin",
  partnership: "partnership",
  outsider: "partnership",
  ops: "ops",
  ops2: "ops",
  field: "field",
  donor: "donor",
} satisfies Record<string, Role>;
type User = keyof typeof roles;
const cookies = new Map<User, string>();

const userId = (key: User) => `workflow-${key}`;
const email = (key: User) => `${userId(key)}@example.org`;

async function signIn(address: string, credential: string) {
  const response = await request(app).post("/api/auth/sign-in/email")
    .set("Origin", origin).send({ email: address, password: credential });
  expect(response.status, JSON.stringify(response.body)).toBe(200);
  const headers: unknown = response.headers["set-cookie"];
  const cookies = Array.isArray(headers) ? headers.filter((header): header is string => typeof header === "string") : [];
  const sessionCookie = cookies.find((header) => header.includes("better-auth.session_token="));
  expect(sessionCookie).toBeDefined();
  return sessionCookie!.split(";")[0]!;
}

const get = (user: User, path: string) => request(app).get(path).set("Cookie", cookies.get(user)!);
const post = (user: User, path: string, body: object) => request(app).post(path).set("Cookie", cookies.get(user)!).send(body);

const taskInput = {
  projectId,
  title: "Collect the classroom checklists",
  assigneeId: userId("ops"),
  dueDate: date,
  priority: "HIGH",
};
const changeInput = { projectId, activityId, kind: "EXTRA_FUNDS", amount: "18500.50", reason: "Replace classroom projectors." };
const fieldInput = { projectId, siteId, fullName: "Asha Shinde", email: "Asha.Shinde@example.org", reason: "Run weekend sessions." };
const donorApproval = {
  decision: "APPROVED", decidedOn: "2026-01-01", decidedByName: "Asha", note: "Approved for the next cycle.",
  evidenceBlobKey: `uploads/${userId("partnership")}/donor-email.png`,
};
const approval = { decision: "APPROVED", note: "Approved for the next cycle." };

async function reset() {
  await prisma.$executeRaw`TRUNCATE TABLE "partner", "user" RESTART IDENTITY CASCADE`;
}

beforeAll(async () => {
  await reset();
  const credential = await hashPassword(password);
  for (const [key, role] of Object.entries(roles) as [User, Role][]) {
    await prisma.user.create({
      data: {
        id: userId(key), email: email(key), name: key, role, emailVerified: true,
        accounts: { create: { id: randomUUID(), accountId: userId(key), providerId: "credential", password: credential } },
      },
    });
    cookies.set(key, await signIn(email(key), password));
  }

  for (const [id, site, milestone] of [
    [projectId, siteId, milestoneId], [otherProjectId, otherSiteId, otherMilestoneId],
  ] as const) {
    await prisma.project.create({
      data: {
        id, code: id, name: id === projectId ? "Pune classrooms" : "Nagpur classrooms",
        createdById: userId("admin"), startDate: dateBefore, endDate: dateAfter,
        sites: { create: { id: site, name: "Classroom site", district: "Pune", state: "Maharashtra" } },
        milestones: { create: { id: milestone, title: "Classrooms ready", targetDate: dateBefore } },
      },
    });
  }

  await prisma.projectMember.createMany({
    data: [
      { projectId, userId: userId("partnership"), role: "PARTNERSHIP_MANAGER" },
      { projectId, userId: userId("ops"), role: "OPS_MANAGER" },
      { projectId, userId: userId("ops2"), role: "VIEWER" },
      { projectId, userId: userId("field"), role: "FIELD", siteId },
      { projectId: otherProjectId, userId: userId("outsider"), role: "PARTNERSHIP_MANAGER" },
    ],
  });
  await prisma.activity.create({
    data: { id: activityId, milestoneId, siteId, title: "Set up tablets", dueDate: dateAfter },
  });
}, 15_000);

afterAll(async () => {
  await reset();
  await prisma.$disconnect();
});

beforeEach(async () => {
  await prisma.$executeRaw`TRUNCATE TABLE "task", "change_request", "donor_decision", "account_request" RESTART IDENTITY CASCADE`;
  await prisma.activity.update({ where: { id: activityId }, data: { dueDate: dateAfter, budgetAmount: null } });
});

describe("L0 workflow routes", () => {
  it("requires sessions and refuses the wrong roles before validating inputs", async () => {
    for (const path of ["/api/tasks", "/api/requests", "/api/account-requests", "/api/calendar"]) {
      await request(app).get(path).expect(401);
      await get("donor", path).expect(403);
    }
    await post("admin", "/api/tasks", {}).expect(403);
    await post("field", "/api/tasks", {}).expect(403);
    await post("admin", "/api/requests", {}).expect(403);
    await post("partnership", "/api/account-requests", {}).expect(403);
    await get("field", "/api/calendar").expect(403);
    await get("outsider", `/api/tasks?scope=invalid&projectId=${projectId}`).expect(403);
    await get("outsider", `/api/requests?status=invalid&projectId=${projectId}`).expect(403);
    await post("outsider", "/api/tasks", { projectId }).expect(403);
    await post("outsider", "/api/requests", { projectId }).expect(403);
    await post("ops", "/api/account-requests", { projectId: otherProjectId }).expect(403);
    await request(app).post("/api/requests").set("Cookie", cookies.get("ops")!)
      .type("text").send("plain text").expect(415);
  });

  it("assigns to the next role on the project and limits reads and writes to task participants", async () => {
    await post("partnership", "/api/tasks", { ...taskInput, assigneeId: userId("field") }).expect(400);
    await post("outsider", "/api/tasks", { ...taskInput, projectId: otherProjectId }).expect(400);
    await post("partnership", "/api/tasks", { ...taskInput, milestoneId: otherMilestoneId }).expect(400);
    await post("partnership", "/api/tasks", { ...taskInput, dueDate: "2030-02-30" }).expect(400);

    const task = await post("partnership", "/api/tasks", taskInput).expect(201);
    const id: string = task.body.id;
    expect(task.body).toEqual({
      id, projectId, projectName: "Pune classrooms", title: taskInput.title, description: null,
      assignee: { id: userId("ops"), name: "ops", role: "ops" },
      createdBy: { id: userId("partnership"), name: "partnership", role: "partnership" },
      dueDate: date, priority: "HIGH", status: "TODO", milestoneId: null, activityId: null,
      createdAt: expect.any(String), updatedAt: expect.any(String),
    });
    expect((await get("admin", `/api/tasks?scope=assigned&projectId=${projectId}`).expect(200)).body.items).toEqual([task.body]);
    await post("admin", `/api/tasks/${id}/status`, { status: "DONE" }).expect(403);
    expect((await get("ops", "/api/tasks?scope=assigned&status=TODO").expect(200)).body.items).toContainEqual(task.body);
    expect((await get("partnership", "/api/tasks?scope=created").expect(200)).body.items).toContainEqual(task.body);
    expect((await get("ops2", "/api/tasks?scope=assigned").expect(200)).body).toEqual({ items: [] });
    await post("ops2", `/api/tasks/${id}/status`, { status: "INVALID" }).expect(403);
    await post("outsider", `/api/tasks/${id}/status`, { status: "DONE" }).expect(403);

    const update = await post("ops", `/api/tasks/${id}/status`, { status: "BLOCKED", note: "Checklist missing." }).expect(200);
    expect(update.body.status).toBe("BLOCKED");
    expect((await get("ops", "/api/tasks?scope=assigned&status=TODO").expect(200)).body.items).toEqual([]);

    const fieldTask = await post("ops", "/api/tasks", {
      ...taskInput, assigneeId: userId("field"), milestoneId, activityId,
    }).expect(201);
    expect((await get("field", "/api/tasks?scope=assigned").expect(200)).body.items).toEqual([fieldTask.body]);
    await post("field", `/api/tasks/${fieldTask.body.id}/status`, { status: "IN_PROGRESS" }).expect(200);
    await post("ops", `/api/tasks/${fieldTask.body.id}/status`, { status: "DONE" }).expect(200);

    const events = await prisma.taskEvent.findMany({ where: { taskId: id }, orderBy: { id: "asc" } });
    expect(events.map((event) => [event.status, event.note])).toEqual([["TODO", null], ["BLOCKED", "Checklist missing."]]);
    await expect(prisma.taskEvent.delete({ where: { id: events[0]!.id } })).rejects.toThrow(/append-only/i);
    expect(await prisma.auditLog.count({ where: { entityType: "task", entityId: id } })).toBe(2);

    const membership = await prisma.projectMember.delete({ where: { projectId_userId: { projectId, userId: userId("field") } } });
    try {
      expect((await get("field", "/api/tasks?scope=assigned").expect(200)).body).toEqual({ items: [] });
      await post("field", `/api/tasks/${fieldTask.body.id}/status`, { status: "INVALID" }).expect(403);
    } finally {
      await prisma.projectMember.create({ data: membership });
    }
  });

  it("forwards to the donor and atomically approves an increase only once", async () => {
    for (const actor of ["admin", "field", "outsider"] as const) {
      await post(actor, "/api/requests", changeInput).expect(403);
    }
    await get("field", "/api/requests").expect(403);
    await post("ops", "/api/requests", { ...changeInput, activityId: undefined }).expect(400);
    await post("ops", "/api/requests", { ...changeInput, amount: "0" }).expect(400);
    const created = await post("ops", "/api/requests", changeInput).expect(201);
    const id: string = created.body.id;
    expect(created.body).toMatchObject({
      projectId, activityId, kind: "EXTRA_FUNDS", amount: "18500.50", status: "PENDING",
      donorDecisions: [], legacyDecision: null, raisedBy: { id: userId("ops"), role: "ops" },
    });
    expect((await get("ops", `/api/requests?status=PENDING&activityId=${activityId}`).expect(200)).body.items).toEqual([created.body]);
    expect((await get("outsider", "/api/requests").expect(200)).body.items).toEqual([]);
    await post("admin", `/api/requests/${id}/decision`, {}).expect(404);
    for (const actor of ["ops", "outsider", "admin"] as const) {
      await post(actor, `/api/requests/${id}/forward`, {}).expect(403);
      await post(actor, `/api/requests/${id}/donor-decision`, donorApproval).expect(403);
    }
    await post("partnership", `/api/requests/${id}/donor-decision`, donorApproval).expect(409);
    const forwarded = await post("partnership", `/api/requests/${id}/forward`, {}).expect(200);
    expect(forwarded.body).toMatchObject({
      status: "FORWARDED_TO_DONOR", forwardedById: userId("partnership"), forwardedAt: expect.any(String),
    });
    await post("partnership", `/api/requests/${id}/forward`, {}).expect(409);
    await post("partnership", `/api/requests/${id}/donor-decision`, { ...donorApproval, evidenceBlobKey: undefined }).expect(400);
    await post("partnership", `/api/requests/${id}/donor-decision`, { ...donorApproval, evidenceBlobKey: "uploads/other/email.png" }).expect(403);
    const results = await Promise.all([
      post("partnership", `/api/requests/${id}/donor-decision`, donorApproval),
      post("partnership", `/api/requests/${id}/donor-decision`, donorApproval),
    ]);
    expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
    const approved = results.find(({ status }) => status === 200)!.body;
    expect(approved).toMatchObject({ status: "APPROVED", donorDecisions: [{
      ...donorApproval, recordedById: userId("partnership"), subjectId: id, subjectType: "CHANGE_REQUEST",
    }] });
    expect((await get("admin", "/api/requests?status=APPROVED").expect(200)).body.items).toEqual([approved]);
    expect((await prisma.activity.findUniqueOrThrow({ where: { id: activityId } })).budgetAmount?.toFixed(2)).toBe("18500.50");
    const decision = await prisma.donorDecision.findFirstOrThrow({ where: { subjectId: id } });
    await expect(prisma.donorDecision.update({ where: { id: decision.id }, data: { note: "Other" } })).rejects.toThrow(/append-only/i);
    expect(await prisma.auditLog.count({ where: { entityType: "change_request", entityId: id } })).toBe(3);
    expect(await prisma.auditLog.count({ where: { entityType: "activity", entityId: activityId } })).toBe(1);
  });

  it("applies an approved extension, leaves rejections unchanged and audits a withdrawal", async () => {
    const extension = { projectId, activityId, kind: "TIMELINE_EXTENSION", reason: "School holidays", neededBy: "2030-04-01" };
    const rejected = await post("partnership", "/api/requests", extension).expect(201);
    await post("partnership", `/api/requests/${rejected.body.id}/forward`, {}).expect(200);
    await post("partnership", `/api/requests/${rejected.body.id}/donor-decision`, { ...donorApproval, decision: "REJECTED" }).expect(200);
    expect((await prisma.activity.findUniqueOrThrow({ where: { id: activityId } })).dueDate).toEqual(dateAfter);

    const raised = await post("ops", "/api/requests", extension).expect(201);
    await post("partnership", `/api/requests/${raised.body.id}/forward`, {}).expect(200);
    await post("partnership", `/api/requests/${raised.body.id}/donor-decision`, donorApproval).expect(200);
    expect((await prisma.activity.findUniqueOrThrow({ where: { id: activityId } })).dueDate).toEqual(parseDateOnly(extension.neededBy));

    const withdrawn = await post("ops", "/api/requests", { projectId, kind: "OTHER", reason: "Need a different venue" }).expect(201);
    const path = `/api/requests/${withdrawn.body.id}/withdraw`;
    const reason = "Venue became available";
    await post("outsider", path, { reason }).expect(403);
    await post("partnership", path, { reason }).expect(403);
    await post("admin", path, { reason }).expect(403);
    expect((await post("ops", path, { reason }).expect(200)).body.status).toBe("WITHDRAWN");
    const history = await prisma.auditLog.findFirstOrThrow({ where: { entityId: withdrawn.body.id, action: "cancel" } });
    expect(history.afterJson).toEqual({ status: "WITHDRAWN", reason });
  });

  it("projects a historical admin decision in the read-only request history", async () => {
    const legacy = await prisma.changeRequest.create({
      data: { projectId, kind: "OTHER", reason: "Old request", raisedById: userId("partnership") },
    });
    await prisma.changeRequestDecision.create({
      data: { requestId: legacy.id, byId: userId("admin"), decision: "REJECTED", note: "Historical refusal" },
    });
    const res = await get("admin", "/api/requests?status=REJECTED").expect(200);
    expect(res.body.items).toMatchObject([{
      id: legacy.id, status: "REJECTED", donorDecisions: [], legacyDecision: { note: "Historical refusal" },
    }]);
  });

  it("provisions exactly one site-scoped field login and reveals its password only at approval", async () => {
    await post("ops", "/api/account-requests", { ...fieldInput, siteId: otherSiteId }).expect(400);
    const raised = await post("ops", "/api/account-requests", fieldInput).expect(201);
    const id: string = raised.body.id;
    expect(raised.body).toMatchObject({
      projectId, projectName: "Pune classrooms", siteId, siteName: "Classroom site", fullName: fieldInput.fullName,
      email: "asha.shinde@example.org", phone: null, status: "PENDING", decision: null, createdUserId: null,
      requestedBy: { id: userId("ops"), name: "ops" },
    });
    expect((await get("ops2", "/api/account-requests").expect(200)).body).toEqual({ items: [] });
    expect((await get("ops", "/api/account-requests?status=PENDING").expect(200)).body.items).toEqual([raised.body]);
    expect((await get("admin", "/api/account-requests?status=PENDING").expect(200)).body.items).toEqual([raised.body]);
    await post("ops", `/api/account-requests/${id}/decision`, approval).expect(403);

    const results = await Promise.all([post("admin", `/api/account-requests/${id}/decision`, approval),
      post("admin2", `/api/account-requests/${id}/decision`, approval)]);
    expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
    const approvedResponse = results.find(({ status }) => status === 200)!;
    expect(approvedResponse.get("Cache-Control")).toBe("no-store");
    const approved = approvedResponse.body;
    expect(approved).toMatchObject({
      status: "APPROVED", createdUserId: expect.any(String), temporaryPassword: expect.any(String),
      decision: { note: approval.note, at: expect.any(String) },
    });
    const loginCookie = await signIn(approved.email, approved.temporaryPassword);
    const me = await request(app).get("/api/me").set("Cookie", loginCookie).expect(200);
    expect(me.body.user).toMatchObject({ id: approved.createdUserId, role: "field" });
    const membership = await prisma.projectMember.findFirstOrThrow({ where: { userId: approved.createdUserId } });
    expect(membership).toMatchObject({ projectId, siteId, role: "FIELD" });

    const listing = await get("admin", "/api/account-requests?status=APPROVED").expect(200);
    expect(listing.body.items[0]).not.toHaveProperty("temporaryPassword");
    const audit = await prisma.auditLog.findMany({ where: { entityId: { in: [id, approved.createdUserId, membership.id] } } });
    expect(audit).toHaveLength(4);
    expect(JSON.stringify(audit)).not.toContain(approved.temporaryPassword);
    await expect(prisma.accountRequestDecision.delete({ where: { requestId: id } })).rejects.toThrow(/append-only/i);
  });

  it("can reject without a login and keeps a provisioning failure pending", async () => {
    const duplicate = await post("ops", "/api/account-requests", { ...fieldInput, email: email("field") }).expect(201);
    const id: string = duplicate.body.id;
    await expect(prisma.accountRequestDecision.create({
      data: { requestId: id, byId: userId("ops"), decision: "REJECTED", note: "Self decision" },
    })).rejects.toThrow(/cannot decide it/);

    await post("admin", `/api/account-requests/${id}/decision`, approval).expect(400);
    expect(await prisma.accountRequestDecision.findUnique({ where: { requestId: id } })).toBeNull();
    expect(await prisma.auditLog.count({ where: { entityType: "account_request", entityId: id } })).toBe(1);
    const rejected = await post("admin", `/api/account-requests/${id}/decision`, {
      decision: "REJECTED", note: "This person already has a field login.",
    }).expect(200);
    expect(rejected.body).toMatchObject({ status: "REJECTED", createdUserId: null });
    expect(rejected.body).not.toHaveProperty("temporaryPassword");
  });

  it("combines in-range events without revealing other projects, roles or task assignments", async () => {
    const task = await post("partnership", "/api/tasks", taskInput).expect(201);
    await post("ops", `/api/tasks/${task.body.id}/status`, { status: "BLOCKED" }).expect(200);
    await post("ops", "/api/tasks", { ...taskInput, assigneeId: userId("field"), activityId }).expect(201);

    const grantId = "workflow-grant";
    const instalmentId = "workflow-instalment";
    await prisma.partner.create({
      data: {
        name: "Shared funder",
        grants: {
          create: {
            id: grantId, title: "Digital classrooms", totalAmount: "3000", startDate: dateBefore,
            funding: { create: [{ projectId, amount: "1500" }, { projectId: otherProjectId, amount: "1500" }] },
            instalments: { create: { id: instalmentId, label: "First instalment", dueOn: dateBefore, amount: "1000", createdById: userId("partnership") } },
          },
        },
      },
    });
    await prisma.fundReceipt.create({
      data: { projectId, grantId, instalmentId, amount: "1000", receivedOn: dateBefore, recordedById: userId("partnership") },
    });
    const kind = await prisma.reportKind.findUniqueOrThrow({ where: { key: "PROGRESS" } });
    const report = await prisma.reportDue.create({
      data: { projectId, kindId: kind.id, periodStart: dateBefore, periodEnd: dateBefore, dueOn: dateAfter, createdById: userId("partnership") },
    });
    await prisma.reportSnapshot.create({
      data: {
        projectId, periodStart: dateBefore, periodEnd: dateBefore, versionNo: 1, dataJson: {},
        templateVersion: "1", pdfBlobKey: "workflow-test-report", generatedById: userId("partnership"),
        issue: { create: { issuedById: userId("partnership") } },
      },
    });
    await prisma.submission.create({
      data: {
        projectId, periodStart: dateBefore, periodEnd: dateBefore, submittedById: userId("ops"),
        activityStates: { create: { activityId, state: "COMPLETED" } },
        reviews: { create: { reviewerId: userId("partnership"), decision: "APPROVED" } },
      },
    });
    await prisma.activity.create({
      data: { milestoneId, siteId, title: "Archived activity", dueDate: dateAfter, archivedAt: dateBefore },
    });
    const path = "/api/calendar?from=2030-02-15&to=2030-02-25";
    await get("partnership", "/api/calendar?from=2030-02-25&to=2030-02-15").expect(400);
    await get("partnership", "/api/calendar?from=2030-02-30&to=2030-02-25").expect(400);
    const items: CalendarItem[] = (await get("partnership", path).expect(200)).body.items;
    expect(new Set(items.map((item) => item.kind))).toEqual(new Set(["ACTIVITY", "INSTALMENT", "MILESTONE", "REPORT_DUE", "TASK"]));
    expect(items.every((item) => item.projectId === projectId && item.href.startsWith("/"))).toBe(true);
    expect(items.map((item) => item.date)).toEqual(items.map((item) => item.date).sort());
    expect(items).toHaveLength(5);
    expect(items).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: activityId, date: "2030-02-25", status: "COMPLETED" }),
      expect.objectContaining({ id: milestoneId, date: "2030-02-15", status: "done" }),
      expect.objectContaining({ id: report.id, status: "met" }),
      expect.objectContaining({ kind: "INSTALMENT", status: "received" }),
      expect.objectContaining({ title: taskInput.title, kind: "TASK", status: "BLOCKED" }),
    ]));

    const opsItems: CalendarItem[] = (await get("ops", path).expect(200)).body.items;
    expect(opsItems.some((item) => item.kind === "INSTALMENT")).toBe(false);
    expect(opsItems.filter((item) => item.kind === "TASK")).toHaveLength(2);
    const otherItems: CalendarItem[] = (await get("outsider", path).expect(200)).body.items;
    expect(otherItems.map((item) => item.projectId)).toEqual([otherProjectId, otherProjectId]);
    expect((await get("partnership", "/api/calendar?from=2030-02-26&to=2030-02-28").expect(200)).body).toEqual({ items: [] });
  });
});
