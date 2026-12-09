import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createApp } from "@/app";
import { prisma } from "@/lib/db";

vi.mock("@/modules/storage/blob", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/modules/storage/blob")>(),
  uploadBlob: async () => undefined,
  createUploadSasUrl: async () => ({ url: "https://blob.test/upload", expiresAt: "2026-05-01T00:00:00Z" }),
  inspectUploadedBlob: async () => ({
    contentLength: 1024,
    contentType: "image/png",
    headerBytes: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
  }),
}));

const app = createApp();
const origin = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
const password = "OversightTest123!";
const identities = {
  admin: { id: "oversight-admin", role: "admin" },
  partnership: { id: "oversight-pm", role: "partnership" },
  ops: { id: "oversight-ops", role: "ops" },
  outsidePartnership: { id: "oversight-other-pm", role: "partnership" },
  outsideOps: { id: "oversight-other-ops", role: "ops" },
} as const;
type Identity = keyof typeof identities;
type Agent = ReturnType<typeof request.agent>;
type StaffWriter = "partnership" | "ops";

const pmId = identities.partnership.id;
const opsId = identities.ops.id;
const fieldId = "oversight-field";
const partnerId = "oversight-funder";
const grantId = "oversight-grant";
const projectId = "oversight-project";
const project = `/api/projects/${projectId}`;
const grant = `/api/grants/${grantId}`;
const report = "/api/reports/oversight-report";
const issuedReport = "/api/reports/oversight-issued-report";
const period = { periodStart: "2026-04-01", periodEnd: "2026-04-30" };
const starts = new Date("2026-01-01");
const ends = new Date("2027-01-01");
const dates = { periodStart: new Date(period.periodStart), periodEnd: new Date(period.periodEnd) };
const milestoneId = "oversight-milestone";
const kpiId = "oversight-kpi";
const siteId = "oversight-site";
const archiveSiteId = "oversight-disused-site";
const activityId = "oversight-activity";
const reason = { reason: "Revised donor schedule" };
const photo = { fileName: "visit.png", contentType: "image/png", sizeBytes: 1024 };
const blobName = `uploads/${opsId}/visit.png`;
const grantBody = { title: "Annual grant", totalAmount: "5000", startDate: "2026-01-01" };

function expectForbidden(response: { status: number; body: unknown }) {
  expect(response.status).toBe(403);
  expect(response.body).toEqual({ error: { code: "forbidden", message: expect.any(String) } });
}

async function signIn(id: string): Promise<Agent> {
  const agent = request.agent(app);
  const response = await agent.post("/api/auth/sign-in/email")
    .set("Origin", origin)
    .send({ email: `${id}@nirman.org`, password });
  expect(response.status, JSON.stringify(response.body)).toBe(200);
  return agent;
}

async function clearFixtures() {
  await prisma.$executeRawUnsafe('TRUNCATE TABLE "partner", "user" RESTART IDENTITY CASCADE');
  await prisma.uploadedPhoto.deleteMany({ where: { uploadedById: opsId } });
  await prisma.programTemplate.deleteMany({ where: { name: { startsWith: "Oversight test" } } });
  await prisma.expenseCategory.deleteMany({ where: { name: { startsWith: "Oversight test" } } });
  await prisma.reportKind.deleteMany({ where: { label: { startsWith: "Oversight test" } } });
}

async function seedProjectFixtures() {
  await prisma.partner.create({
    data: { id: partnerId, name: "Oversight Foundation", grants: {
      create: { id: grantId, title: "Annual grant", startDate: starts, totalAmount: "5000" },
    } },
  });
  await prisma.project.create({
    data: {
      id: projectId, code: "OVER-1", name: "Operations project", startDate: starts, endDate: ends, createdById: pmId,
      members: { create: [{ userId: pmId, role: "PARTNERSHIP_MANAGER" }, { userId: opsId, role: "OPS_MANAGER" }] },
      funding: { create: { grantId, amount: "500" } },
      sites: { create: [
        { id: siteId, name: "School" },
        { id: archiveSiteId, name: "Former school" },
        { id: "oversight-archived-site", name: "Closed school", archivedAt: starts },
      ] },
      milestones: { create: { id: milestoneId, title: "School visits", targetDate: ends } },
      kpis: { create: { id: kpiId, name: "Visits", unit: "visits", type: "OUTPUT", aggregation: "INCREMENTAL" } },
    },
  });
  await prisma.activity.createMany({ data: [
    { id: activityId, title: "Deliver sessions", milestoneId },
    { id: "oversight-archived-activity", title: "Previous sessions", milestoneId, archivedAt: starts },
  ] });
  await prisma.submission.createMany({
    data: [
      { id: "oversight-submission", projectId, submittedById: opsId, ...dates },
      { id: "oversight-field-submission", projectId, siteId, submittedById: fieldId, ...dates },
    ],
  });
  await prisma.comment.create({ data: {
    id: "oversight-comment", projectId, milestoneId, body: "Waiting on approval", authorId: opsId, isBlocker: true,
  } });
  const snapshot = { projectId, generatedById: pmId, ...dates, templateVersion: "2", dataJson: {} };
  await prisma.reportSnapshot.createMany({ data: [
    { ...snapshot, id: "oversight-report", versionNo: 1, pdfBlobKey: "oversight.pdf" },
    { ...snapshot, id: "oversight-issued-report", versionNo: 2, pdfBlobKey: "issued.pdf" },
  ] });
  await prisma.reportIssue.create({ data: { snapshotId: "oversight-issued-report", issuedById: pmId } });
  await prisma.projectMember.create({ data: { id: "oversight-existing-member", projectId, siteId, role: "FIELD", userId: "oversight-existing-field" } });
}

async function seedFinancialFixtures() {
  await prisma.grantInstalment.create({ data: {
    id: "oversight-instalment", grantId, label: "First payment", amount: "200", dueOn: ends, createdById: pmId,
  } });
  await prisma.fundReceipt.create({ data: {
    id: "oversight-receipt", projectId, grantId, amount: "200.25", receivedOn: starts, recordedById: pmId,
  } });
  await prisma.expenseEntry.create({ data: {
    id: "oversight-expense", projectId, amount: "75.15", spentOn: starts, recordedById: opsId, description: "[Training] Staff workshop",
  } });
  await prisma.reportKind.createMany({ data: [
    { id: "oversight-kind", key: "OVERSIGHT_TEST", label: "Oversight test quarterly" },
    { id: "oversight-archived-kind", key: "OVERSIGHT_ARCHIVED", label: "Oversight test previous", archivedAt: starts },
  ] });
  await prisma.reportDue.create({ data: {
    id: "oversight-due", projectId, kindId: "oversight-kind", ...dates, dueOn: ends, createdById: pmId,
  } });
  await prisma.expenseCategory.createMany({ data: [
    { id: "oversight-category", name: "Oversight test travel" },
    { id: "oversight-archived-category", name: "Oversight test old travel", archivedAt: starts },
  ] });
  await prisma.programTemplate.createMany({ data: [
    { id: "oversight-program", name: "Oversight test programme" },
    { id: "oversight-archived-program", name: "Oversight test old programme", archivedAt: starts },
  ] });
  await prisma.auditLog.create({ data: { actorId: pmId, entityType: "project", entityId: projectId, action: "create" } });
}

interface Operation {
  method?: "post" | "put" | "patch" | "delete";
  path: string;
  role: StaffWriter;
  scoped?: true;
  body?: Record<string, unknown>;
  status?: 200 | 201;
}

const operations: Operation[] = [
  { path: "/api/partners", role: "partnership", body: { name: "New funder" } },
  { path: `/api/partners/${partnerId}`, method: "put", role: "partnership", status: 200, body: { name: "Renamed funder" } },
  { path: `/api/partners/${partnerId}/grants`, role: "partnership", body: grantBody },
  { path: grant, method: "put", role: "partnership", status: 200, body: grantBody },
  { path: `${grant}/funding/${projectId}`, method: "put", role: "partnership", scoped: true, status: 200, body: { amount: "600" } },
  { path: `${grant}/instalments`, role: "partnership", body: { label: "Second payment", dueOn: "2026-12-31", amount: "300" } },
  { path: `${grant}/instalments/oversight-instalment/cancel`, role: "partnership", status: 200, body: reason },
  { path: "/api/projects", role: "partnership", body: {
    name: "New project", code: "OVER-2", grantId, fundingAmount: "100", startDate: "2026-01-01", endDate: "2026-12-31", memberIds: [],
  } },
  { path: `${project}/milestones`, role: "partnership", scoped: true, body: { title: "New milestone", targetDate: "2026-12-31" } },
  { path: `${project}/kpis`, role: "partnership", scoped: true, body: {
    name: "People reached", unit: "people", type: "OUTPUT", aggregation: "INCREMENTAL",
    frequency: "MONTHLY", targetValue: "100", deadline: "2026-12-31",
  } },
  { path: `${project}/kpis/${kpiId}/target`, role: "partnership", scoped: true, body: {
    targetValue: "200", deadline: "2026-12-31", reason: reason.reason,
  } },
  { path: `${project}/sites`, role: "ops", scoped: true, body: { name: "New school" } },
  { path: `${project}/sites/${siteId}`, method: "patch", role: "ops", scoped: true, status: 200, body: { district: "Pune" } },
  { path: `${project}/sites/${archiveSiteId}/archive`, role: "ops", scoped: true, status: 200 },
  { path: `${project}/sites/oversight-archived-site/restore`, role: "ops", scoped: true, status: 200 },
  { path: `${project}/milestones/${milestoneId}/activities`, role: "ops", scoped: true, body: { title: "Train coordinators" } },
  { path: `${project}/activities/${activityId}`, method: "patch", role: "ops", scoped: true, status: 200, body: { title: "Run workshop" } },
  { path: `${project}/activities/${activityId}/archive`, role: "ops", scoped: true, status: 200 },
  { path: `${project}/activities/oversight-archived-activity/restore`, role: "ops", scoped: true, status: 200 },
  { path: `${project}/members`, role: "ops", scoped: true, body: { userId: fieldId, role: "FIELD", siteId } },
  { path: `${project}/submissions`, role: "ops", scoped: true, body: {
    ...period, values: [{ kpiId, siteId, value: "1" }], activities: [], evidence: [],
  } },
  { path: "/api/submissions/oversight-field-submission/checks", role: "ops", scoped: true, body: { decision: "PASSED" } },
  { path: "/api/submissions/oversight-submission/reviews", role: "partnership", scoped: true, body: { decision: "APPROVED" } },
  { path: `${project}/comments`, role: "ops", scoped: true, body: { milestoneId, body: "School confirmed the date" } },
  { path: `${project}/comments/oversight-comment/resolve`, role: "partnership", scoped: true, status: 200 },
  { path: `${project}/money/receipts`, role: "partnership", scoped: true, body: { grantId, amount: "100.20", receivedOn: period.periodEnd } },
  { path: `${project}/money/receipts/oversight-receipt/correct`, role: "partnership", scoped: true, body: { cancel: true } },
  { path: `${project}/money/expenses`, role: "ops", scoped: true, body: {
    category: "Training", description: "School visit", amount: "10.15", spentOn: period.periodEnd,
  } },
  { path: `${project}/money/expenses/oversight-expense/checks`, role: "partnership", scoped: true, body: { decision: "VERIFIED" } },
  { path: `${project}/reports`, role: "partnership", scoped: true, body: period },
  { path: `${project}/reports/dues`, role: "partnership", scoped: true, body: { ...period, kind: "OVERSIGHT_TEST", dueOn: "2026-05-31" } },
  { path: `${project}/reports/dues/oversight-due/cancel`, role: "partnership", scoped: true, status: 200, body: reason },
  { path: `${report}/issue`, role: "partnership", scoped: true },
  { path: `${issuedReport}/replies`, role: "partnership", scoped: true, body: { partnerId, body: "Thank you for the question." } },
  { path: "/api/programs", role: "partnership", body: { name: "Oversight test new programme" } },
  { path: "/api/programs/oversight-program", method: "put", role: "partnership", status: 200, body: { name: "Oversight test revised programme" } },
  { path: "/api/programs/oversight-program/archive", role: "partnership", status: 200 },
  { path: "/api/programs/oversight-archived-program/restore", role: "partnership", status: 200 },
  { path: "/api/catalog/expense-categories", role: "partnership", body: { name: "Oversight test venue" } },
  { path: "/api/catalog/expense-categories/oversight-category/archive", role: "partnership", status: 200 },
  { path: "/api/catalog/expense-categories/oversight-archived-category/restore", role: "partnership", status: 200 },
  { path: "/api/catalog/report-kinds", role: "partnership", body: { label: "Oversight test annual" } },
  { path: "/api/catalog/report-kinds/oversight-kind/archive", role: "partnership", status: 200 },
  { path: "/api/catalog/report-kinds/oversight-archived-kind/restore", role: "partnership", status: 200 },
  { path: "/api/storage/upload-url", role: "ops", status: 200, body: photo },
  { path: "/api/storage/confirm", role: "ops", status: 200, body: { ...photo, blobName } },
];

describe("Admin oversight and operational routes (real authentication and Postgres)", () => {
  const agents = new Map<Identity, Agent>();

  function agent(identity: Identity): Agent {
    const signedIn = agents.get(identity);
    if (!signedIn) throw new Error(`Missing signed-in client for ${identity}`);
    return signedIn;
  }

  beforeAll(async () => {
    await clearFixtures();
    const hash = await hashPassword(password);
    for (const [identity, { id, role }] of Object.entries(identities)) {
      await prisma.user.create({
        data: {
          id, role, email: `${id}@nirman.org`, emailVerified: true, name: identity,
          accounts: { create: { id: randomUUID(), accountId: id, providerId: "credential", password: hash } },
        },
      });
    }
    await prisma.user.createMany({
      data: [fieldId, "oversight-existing-field"].map((id) => ({ id, email: `${id}@nirman.org`, role: "field", name: "Field Ops" })),
    });
    await seedProjectFixtures();
    await seedFinancialFixtures();
    for (const identity of Object.keys(identities) as Identity[]) {
      agents.set(identity, await signIn(identities[identity].id));
    }
  });

  afterAll(async () => {
    await clearFixtures();
    await prisma.$disconnect();
  });

  it("lets admin read projects, partners, exact INR totals and the audit trail without a membership", async () => {
    const admin = agent("admin");
    const list = await admin.get("/api/projects").expect(200);
    expect(list.body.projects).toContainEqual(expect.objectContaining({ id: projectId }));
    await admin.get(project).expect(200);
    const partners = await admin.get("/api/partners").expect(200);
    expect(partners.body.partners).toContainEqual(expect.objectContaining({ id: partnerId }));
    const money = await admin.get(`${project}/money`).expect(200);
    expect(money.body).toMatchObject({ currency: "INR", received: "200.25", spent: "75.15", balance: "125.10" });
    const audit = await admin.get(`/api/audit?entityId=${projectId}`).expect(200);
    expect(audit.body.entries).toContainEqual(expect.objectContaining({ entityId: projectId, actorId: pmId, action: "create" }));

    expectForbidden(await agent("outsideOps").get(project));
    expectForbidden(await agent("outsideOps").get(`${project}/money`));
    expectForbidden(await agent("ops").get("/api/partners"));
    expectForbidden(await agent("partnership").get("/api/audit"));
  });

  it("keeps admin access to operational read endpoints that use a narrower team role", async () => {
    for (const path of [
      "/api/projects/options", "/api/partners/portfolio", `/api/partners/${partnerId}`,
      grant, `${grant}/instalments`, "/api/ops/overview",
      `${project}/submissions/form`, "/api/checks/queue", "/api/reviews/queue", "/api/expense-checks/queue",
      `${project}/reports/preview?periodStart=${period.periodStart}&periodEnd=${period.periodEnd}`,
      `${report}/issue`, `${issuedReport}/threads`,
    ]) {
      const response = await agent("admin").get(path);
      expect(response.status, path).toBe(200);
    }
  });

  it("checks read access before validating a team's query or loading its project records", async () => {
    for (const path of ["/api/partners", "/api/reviews/queue", "/api/expense-checks/queue"]) {
      expectForbidden(await agent("ops").get(`${path}?limit=invalid`));
    }
    expectForbidden(await agent("outsideOps").get(`${project}/submissions/form?corrects=&corrects=`));
    expectForbidden(await agent("outsidePartnership").get(`${project}/reports/preview`));
    expectForbidden(await agent("outsidePartnership").get(`${report}/issue`));
    expectForbidden(await agent("outsidePartnership").get(`${issuedReport}/threads`));
  });

  it("keeps user administration with Admin and audits the changes", async () => {
    const admin = agent("admin");
    const person = { name: "New hire", email: "oversight-hire@nirman.org", password, role: "ops" };
    expectForbidden(await agent("partnership").post("/api/people").send(person));
    await admin.get("/api/people").expect(200);
    const { body } = await admin.post("/api/people").send(person).expect(201);
    const personPath = `/api/people/${body.id}`;
    expectForbidden(await agent("partnership").patch(`${personPath}/role`).send({ role: "partnership" }));
    await admin.patch(`${personPath}/role`).send({ role: "partnership" }).expect(200);
    expectForbidden(await agent("partnership").post(`${personPath}/disable`).send({ reason: "Left team" }));
    await admin.post(`${personPath}/disable`).send({ reason: "Left team" }).expect(200);
    expectForbidden(await agent("partnership").post(`${personPath}/enable`));
    await admin.post(`${personPath}/enable`).expect(200);
    const audit = await admin.get(`/api/audit?entityId=${body.id}`).expect(200);
    expect(audit.body.entries.map((entry: { action: string }) => entry.action)).toEqual(["enable", "disable", "role_change", "create"]);
  });

  it("requires an active Partnerships manager before an account can leave that role", async () => {
    const admin = agent("admin");
    await prisma.projectMember.create({
      data: { projectId, role: "PARTNERSHIP_MANAGER", userId: identities.admin.id },
    });
    const person = `/api/people/${pmId}`;
    await admin.patch(`${person}/role`).send({ role: "admin" }).expect(409);
    await admin.post(`${person}/disable`).send({ reason: "Left the programme" }).expect(409);
  });

  it.each(operations)("enforces operational access for $path as $role", async ({
    method = "post", path, role, scoped, body = {}, status = 201,
  }) => {
    expectForbidden(await agent("admin")[method](path).send(body));
    const deniedRole = scoped ? (role === "ops" ? "outsideOps" : "outsidePartnership")
      : role === "partnership" ? "ops" : "admin";
    if (deniedRole !== "admin") expectForbidden(await agent(deniedRole)[method](path).send(body));

    const actorId = identities[role].id;
    const before = await prisma.auditLog.count({ where: { actorId } });
    const response = await agent(role)[method](path).send(body);
    expect(response.status, JSON.stringify(response.body)).toBe(status);
    if (path !== "/api/storage/upload-url") {
      expect(await prisma.auditLog.count({ where: { actorId } })).toBeGreaterThan(before);
    }
  });

  it("rejects admin before parsing an operational body", async () => {
    expectForbidden(await agent("admin").post(`${project}/submissions`)
      .set("Content-Type", "application/json").send("{ malformed"));
  });

  it("removes a field assignment only for the project team", async () => {
    const memberId = "oversight-existing-member";
    const path = `${project}/members/${memberId}`;
    expectForbidden(await agent("admin").delete(path));
    expectForbidden(await agent("outsideOps").delete(path));
    await agent("ops").delete(path).expect(200);
    expect(await prisma.auditLog.count({ where: { entityType: "project_member", entityId: memberId, action: "remove" } })).toBe(1);
  });

  it("does not duplicate an upload confirmation's audit entry when retried", async () => {
    const confirm = () => agent("ops").post("/api/storage/confirm").send({ ...photo, blobName: `uploads/${opsId}/retry.png` }).expect(200);
    const first = await confirm();
    const retry = await confirm();
    expect(retry.body.photo.id).toBe(first.body.photo.id);
    expect(await prisma.auditLog.count({ where: { entityType: "uploaded_photo", entityId: first.body.photo.id } })).toBe(1);
  });
});
