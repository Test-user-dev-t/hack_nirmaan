import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createApp } from "@/app";
import { prisma } from "@/lib/db";

vi.mock("@/modules/storage/blob", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/modules/storage/blob")>(),
  uploadBlob: async () => {},
  downloadBlob: async () => Buffer.from("%PDF-test"),
  createUploadSasUrl: async (name: string) => ({ url: `https://blob.test/${name}`, expiresAt: "" }),
  inspectUploadedBlob: async () => ({
    contentType: "image/png",
    contentLength: 8,
    headerBytes: Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10),
  }),
}));

const ORIGIN = process.env.BETTER_AUTH_URL || "http://localhost:3000";
const PASSWORD = "RouteTest123!";
const app = createApp({ ...process.env, TRUST_PROXY: "false", AUTH_RATE_LIMIT_MAX: "3" });

async function truncateAll(): Promise<void> {
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE "partner", "user" RESTART IDENTITY CASCADE`);
}

async function createUser(role: string, id: string): Promise<void> {
  await prisma.user.create({
    data: { id, name: id, email: `${id}@nirman.org`, role, emailVerified: true },
  });
  await prisma.account.create({
    data: {
      id: randomUUID(),
      accountId: id,
      providerId: "credential",
      userId: id,
      password: await hashPassword(PASSWORD),
    },
  });
}

/** Sign in through the real auth route and return a client that keeps the cookie. */
async function signedIn(id: string) {
  const agent = request.agent(app);
  const response = await agent
    .post("/api/auth/sign-in/email")
    .set("Origin", ORIGIN)
    .send({ email: `${id}@nirman.org`, password: PASSWORD });
  expect(response.status).toBe(200);
  return agent;
}

type Agent = Awaited<ReturnType<typeof signedIn>>;

describe("API routes (real Postgres, real sign-in)", () => {
  let admin: Agent;
  let partnership: Agent;
  let outsider: Agent;
  let ops: Agent;
  let projectId: string;
  let kpiId: string;
  let milestoneId: string;
  let fieldSiteId: string;

  async function checkWrite(
    member: Agent, method: "post" | "put" | "patch" | "delete", path: string,
    body?: object, status = method === "post" && body ? 201 : 200
  ) {
    function send(agent: Agent) {
      const call = agent[method](path);
      return body ? call.send(body) : call;
    }
    await send(admin).expect(403).expect(({ body }) => {
      expect(body.error.code).toBe("forbidden");
    });
    return send(member).expect(status);
  }

  async function checkRead(path: string, denied: Agent = outsider) {
    await denied.get(path).expect(403);
    return admin.get(path).expect(200);
  }

  beforeAll(async () => {
    await truncateAll();
    await createUser("admin", "rt-admin");
    await createUser("field", "rt-field");
    await createUser("partnership", "rt-part");
    await createUser("partnership", "rt-outsider");
    await createUser("ops", "rt-ops");
    await prisma.partner.create({
      data: {
        id: "rt-partner",
        name: "Route Partner",
        grants: {
          create: { id: "rt-grant", title: "Grant", totalAmount: "5000", startDate: new Date("2026-01-01") },
        },
      },
    });
    partnership = await signedIn("rt-part");
    outsider = await signedIn("rt-outsider");
    ops = await signedIn("rt-ops");
    admin = await signedIn("rt-admin");
  });

  afterAll(async () => {
    await truncateAll();
    await prisma.$disconnect();
  });

  it("returns the signed-in user from /api/me", async () => {
    const response = await ops.get("/api/me");
    expect(response.status).toBe(200);
    expect(response.body.user).toMatchObject({ id: "rt-ops", role: "ops" });
  });

  it("answers 401 in the shared error shape without a session", async () => {
    for (const path of ["/api/me", "/api/projects", "/api/projects/x", "/api/storage/photos"]) {
      const response = await request(app).get(path);
      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe("unauthenticated");
    }
  });

  it("creates a project, milestone, KPI and new target", async () => {
    const options = await partnership.get("/api/projects/options");
    expect(options.body.grants).toEqual([{ id: "rt-grant", label: "Route Partner: Grant" }]);

    const project = await checkWrite(partnership, "post", "/api/projects", {
      code: "rt-1",
      name: "Route project",
      grantId: "rt-grant",
      fundingAmount: "100",
      startDate: "2026-01-01",
      endDate: "2027-01-01",
      memberIds: ["rt-ops"],
    });
    expect(project.status).toBe(201);
    projectId = project.body.id;

    const milestone = await checkWrite(partnership, "post", `/api/projects/${projectId}/milestones`, {
      title: "Launch", targetDate: "2026-06-01",
    });
    milestoneId = milestone.body.id;

    const kpi = await checkWrite(partnership, "post", `/api/projects/${projectId}/kpis`, {
      name: "Students",
      unit: "students",
      type: "OUTCOME",
      aggregation: "CUMULATIVE",
      frequency: "MONTHLY",
      milestoneId: milestone.body.id,
      targetValue: "500",
      deadline: "2026-12-31",
    });
    expect(kpi.status).toBe(201);
    kpiId = kpi.body.id;

    const change = await checkWrite(partnership, "post", `/api/projects/${projectId}/kpis/${kpiId}/target`, {
      targetValue: "650", deadline: "2026-12-31", reason: "Two more schools",
    });
    expect(change.body).toEqual({ version: 2 });

    const detail = await ops.get(`/api/projects/${projectId}`);
    expect(detail.body.project).toMatchObject({
      code: "RT-1",
      startDate: "2026-01-01",
      partners: ["Route Partner"],
      kpis: [{ milestoneTitle: "Launch", current: { version: 2, targetValue: "650" } }],
    });
    expect((await ops.get("/api/projects")).body.projects).toHaveLength(1);
    expect((await checkRead(`/api/projects/${projectId}`)).body).toEqual(detail.body);
    expect(await prisma.projectMember.count({ where: { userId: "rt-admin" } })).toBe(0);
  });

  it("checks access before it validates input", async () => {
    const asOutsider = await outsider.post(`/api/projects/${projectId}/milestones`).send({});
    expect(asOutsider.status).toBe(403);
    expect((await outsider.get(`/api/projects/${projectId}`)).status).toBe(403);
    expect((await outsider.get("/api/projects")).body.projects).toEqual([]);

    const asOps = await ops.post(`/api/projects/${projectId}/kpis/${kpiId}/target`).send({});
    expect(asOps.status).toBe(403);
    expect((await ops.post("/api/projects").send({})).status).toBe(403);
    expect((await ops.get("/api/projects/options")).status).toBe(403);
  });

  it("submits and reads progress over HTTP with the right roles", async () => {
    const path = `/api/projects/${projectId}/submissions`;
    const body = {
      periodStart: "2026-04-01",
      periodEnd: "2026-04-30",
      values: [{ kpiId, value: "12" }],
      activities: [],
      evidence: [],
    };
    expect((await request(app).get(path)).status).toBe(401);
    expect((await outsider.post(path).send({})).status).toBe(403);
    expect((await partnership.post(path).send(body)).status).toBe(403);
    expect((await partnership.get(`${path}/form`)).status).toBe(403);
    expect((await ops.get(`${path}/form`)).body.kpis).toHaveLength(1);

    const invalid = await ops.post(path).send({ ...body, values: [{ kpiId, value: "-3" }] });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.fieldErrors["values.0.value"]).toMatch(/0 or more/);

    const created = await checkWrite(ops, "post", path, body);
    expect(created.status).toBe(201);
    expect((await partnership.get(path)).body.submissions).toMatchObject([{ state: "submitted" }]);
    await checkRead(path);
    const one = await checkRead(`${path}/${created.body.id}`);
    expect(one.body.submission.values).toMatchObject([{ value: "12" }]);
    expect((await partnership.get(`${path}/missing`)).status).toBe(404);
  });

  it("reviews over HTTP: ops cannot, partnership can, and the queue empties", async () => {
    const path = `/api/projects/${projectId}/submissions`;
    const created = await ops.post(path).send({
      periodStart: "2026-05-01",
      periodEnd: "2026-05-31",
      values: [{ kpiId, value: "13" }],
      activities: [],
      evidence: [],
    });
    const reviewPath = `/api/submissions/${created.body.id}/reviews`;
    expect((await partnership.get("/api/reviews/queue")).body.queue.length).toBeGreaterThan(0);
    expect((await ops.post(reviewPath).send({ decision: "APPROVED" })).status).toBe(403);
    expect((await ops.get("/api/reviews/queue")).status).toBe(403);
    expect((await outsider.post(reviewPath).send({ decision: "APPROVED" })).status).toBe(403);
    expect((await partnership.post("/api/submissions/missing/reviews").send({ decision: "APPROVED" })).status).toBe(404);
    const bad = await partnership.post(reviewPath).send({ decision: "CHANGES_REQUESTED" });
    expect(bad.body.error.fieldErrors.comment).toBe("Say what needs to change.");
    await checkRead("/api/reviews/queue", ops);
    await checkWrite(partnership, "post", reviewPath, { decision: "APPROVED" });
    const detail = await ops.get(`${path}/${created.body.id}`);
    expect(detail.body.submission).toMatchObject({ state: "approved", reviews: [{ decision: "APPROVED" }] });

    const comments = `/api/projects/${projectId}/comments`;
    expect((await outsider.get(comments)).status).toBe(403);
    await checkRead(comments);
    const note = await checkWrite(ops, "post", comments, { body: "Blocked", isBlocker: true, submissionId: created.body.id });
    expect(note.status).toBe(201);
    await checkWrite(partnership, "post", `${comments}/${note.body.id}/resolve`);
  });

  it("serves the dashboard to members only", async () => {
    expect((await request(app).get("/api/dashboard/summary")).status).toBe(401);
    expect((await outsider.get("/api/dashboard/summary")).body.counts.projects).toBe(0);
    expect((await ops.get("/api/dashboard/summary")).body.projects).toHaveLength(1);
    expect((await outsider.get(`/api/dashboard/projects/${projectId}/kpis`)).status).toBe(403);
    expect((await ops.get(`/api/dashboard/projects/${projectId}/kpis`)).body.kpis[0]).toMatchObject({ name: "Students" });
  });

  it("guards report routes: ops cannot generate, outsiders cannot read", async () => {
    const path = `/api/projects/${projectId}/reports`;
    expect((await outsider.get(path)).status).toBe(403);
    expect((await ops.get(path)).body.reports).toEqual([]);
    expect((await ops.post(path).send({ periodStart: "2026-05-01", periodEnd: "2026-05-31" })).status).toBe(403);
    expect((await ops.get(`${path}/preview?periodStart=2026-05-01&periodEnd=2026-05-31`)).status).toBe(403);
    const bad = await partnership.get(`${path}/preview?periodStart=2026-05-31&periodEnd=2026-05-01`);
    expect(bad.body.error.fieldErrors.periodEnd).toBe("Period end must be on or after the start.");
    expect((await partnership.get(`${path}/missing`)).status).toBe(404);

    const period = { periodStart: "2026-05-01", periodEnd: "2026-05-31" };
    await checkRead(path);
    await checkRead(`${path}/preview?${new URLSearchParams(period)}`, ops);
    const snapshot = await checkWrite(partnership, "post", path, period);
    await checkRead(`${path}/${snapshot.body.id}`);
    await checkRead(`${path}/${snapshot.body.id}/download`);

    const issued = `/api/reports/${snapshot.body.id}`;
    await checkRead(`${issued}/issue`, ops);
    await checkWrite(partnership, "post", `${issued}/issue`, {});
    const threads = `${issued}/threads`;
    await checkRead(threads, ops);
    await checkWrite(partnership, "post", `${issued}/replies`, { partnerId: "rt-partner", body: "Thanks for your support." });
    expect((await admin.get(threads).expect(200)).body.threads[0].partnerId).toBe("rt-partner");
  });

  it("guards partner and grant routes by role", async () => {
    expect((await ops.get("/api/partners")).status).toBe(403);
    expect((await ops.post("/api/partners").send({ name: "X" })).status).toBe(403);
    const created = await checkWrite(partnership, "post", "/api/partners", { name: "New partner" });
    expect(created.status).toBe(201);
    const bad = await partnership.post(`/api/partners/${created.body.id}/grants`).send({ title: "G", totalAmount: "-1", startDate: "2026-01-01" });
    expect(bad.body.error.fieldErrors.totalAmount).toMatch(/number of 0 or more/);
    const partner = `/api/partners/${created.body.id}`;
    await checkWrite(partnership, "put", partner, { name: "Renamed" });
    const grantInput = { title: "New grant", totalAmount: "500", startDate: "2026-01-01" };
    const grant = await checkWrite(partnership, "post", `${partner}/grants`, grantInput);
    const grantPath = `/api/grants/${grant.body.id}`;
    await checkWrite(partnership, "put", grantPath, { ...grantInput, title: "Revised grant" });
    const funding = `${grantPath}/funding/${projectId}`;
    await outsider.put(funding).send({ amount: "55" }).expect(403);
    await checkWrite(partnership, "put", funding, { amount: "55" });
    for (const path of ["/api/partners", "/api/partners/portfolio", partner, grantPath]) {
      await checkRead(path, ops);
    }
    await partnership.get("/api/grants/missing").expect(404);

    const schedule = `${grantPath}/instalments`;
    const instalment = await checkWrite(partnership, "post", schedule, { label: "First tranche", dueOn: "2026-06-01", amount: "50" });
    await checkWrite(partnership, "post", `${schedule}/${instalment.body.id}/cancel`, { reason: "Date changed" }, 200);
    await checkRead(schedule, ops);
  });

  it("guards money routes: outsiders cannot read, ops cannot record receipts", async () => {
    const path = `/api/projects/${projectId}/money`;
    expect((await outsider.get(path)).status).toBe(403);
    expect((await ops.get(path)).body).toMatchObject({ received: "0.00", spent: "0.00" });
    expect((await ops.post(`${path}/receipts`).send({ grantId: "x", amount: "1", receivedOn: "2026-01-01" })).status).toBe(403);
    const spend = await checkWrite(ops, "post", `${path}/expenses`, { category: "Travel", description: "Bus", amount: "12.50", spentOn: "2026-01-02" });
    expect((await checkRead(path)).body.spent).toBe("12.50");
    const queue = "/api/expense-checks/queue";
    expect((await checkRead(queue, ops)).body.queue).toEqual([expect.objectContaining({ expenseId: spend.body.id })]);
    await checkWrite(partnership, "post", `${path}/expenses/${spend.body.id}/checks`, { decision: "VERIFIED" });

    const receipt = await checkWrite(partnership, "post", `${path}/receipts`, {
      grantId: "rt-grant", amount: "15.75", receivedOn: "2026-01-01",
    });
    await checkWrite(partnership, "post", `${path}/receipts/${receipt.body.id}/correct`, { cancel: true });
  });

  it("allows delivery staff to set up sites, activities and field assignments", async () => {
    const project = `/api/projects/${projectId}`;
    const site = await checkWrite(ops, "post", `${project}/sites`, { name: "First site" });
    fieldSiteId = site.body.id;
    const sitePath = `${project}/sites/${fieldSiteId}`;
    await checkWrite(ops, "patch", sitePath, { name: "Main site" });
    await checkWrite(ops, "post", `${sitePath}/archive`);
    await checkWrite(ops, "post", `${sitePath}/restore`);
    await checkRead(`${project}/sites`);

    const lineItems = `${project}/milestones/${milestoneId}/activities`;
    const plan = { title: "Visit the site", startDate: "2026-01-02", dueDate: "2026-01-03", budgetAmount: "100.25" };
    await ops.post(lineItems).send({ ...plan, dueDate: "2026-01-01" }).expect(400);
    await ops.post(lineItems).send({ ...plan, budgetAmount: "100.251" }).expect(400);
    await ops.post(`${lineItems}?extra=1`).send(plan).expect(400);
    await outsider.post(lineItems).send(plan).expect(403);
    const activity = await checkWrite(ops, "post", lineItems, plan);
    expect((await ops.get(`${project}/budget`).expect(200)).body.milestones[0].lineItems).toContainEqual(
      expect.objectContaining({ activityId: activity.body.id, ...plan }),
    );
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { entityType: "activity", entityId: activity.body.id, action: "create" } });
    expect(audit.afterJson).toMatchObject(plan);
    const activityPath = `${project}/activities/${activity.body.id}`;
    await checkWrite(ops, "patch", activityPath, { title: "First visit" });
    await checkWrite(ops, "put", activityPath, { title: "Visit the main site" });
    await checkWrite(ops, "post", `${activityPath}/archive`);
    await checkWrite(ops, "post", `${activityPath}/restore`);
    await checkRead(`${project}/activities`);

    const member = await checkWrite(ops, "post", `${project}/members`, { userId: "rt-field", role: "FIELD", siteId: fieldSiteId });
    await checkRead(`${project}/members`);
    await checkWrite(ops, "delete", `${project}/members/${member.body.id}`, undefined, 200);
  });

  it("allows ops to first-check a field update while admin can read the queue", async () => {
    await prisma.submission.create({
      data: {
        id: "rt-field-update", projectId, siteId: fieldSiteId, submittedById: "rt-field",
        periodStart: new Date("2026-06-01"), periodEnd: new Date("2026-06-30"),
      },
    });
    const queue = await checkRead("/api/checks/queue", await signedIn("rt-field"));
    expect(queue.body.queue).toContainEqual(expect.objectContaining({ submissionId: "rt-field-update" }));
    await checkWrite(ops, "post", "/api/submissions/rt-field-update/checks", { decision: "PASSED" });
  });

  it("allows partnerships to manage catalog entries, programs and reporting dues", async () => {
    const suffix = randomUUID().slice(0, 8);
    const reportLabel = `Route test report ${suffix}`;
    for (const [resource, body] of [
      ["expense-categories", { name: `Route-test supplies ${suffix}` }],
      ["report-kinds", { label: reportLabel }],
    ] as const) {
      const path = `/api/catalog/${resource}`;
      const item = await checkWrite(partnership, "post", path, body);
      await checkWrite(partnership, "post", `${path}/${item.body.id}/archive`);
      await checkWrite(partnership, "post", `${path}/${item.body.id}/restore`);
      await admin.get(path).expect(200);
    }
    const template = await checkWrite(partnership, "post", "/api/programs", { name: `Route template ${suffix}` });
    const program = `/api/programs/${template.body.id}`;
    await checkWrite(partnership, "put", program, { name: `Revised route template ${suffix}` });
    await checkWrite(partnership, "post", `${program}/archive`);
    await checkWrite(partnership, "post", `${program}/restore`);
    await admin.get(program).expect(200);
    await checkRead(`${program}/rollup`, ops);

    const kind = await prisma.reportKind.findFirstOrThrow({ where: { label: reportLabel } });
    const path = `/api/projects/${projectId}/reports/dues`;
    const due = await checkWrite(partnership, "post", path, {
      kind: kind.key, periodStart: "2026-06-01", periodEnd: "2026-06-30", dueOn: "2026-07-05",
    });
    await checkWrite(partnership, "post", `${path}/${due.body.id}/cancel`, { reason: "Date changed" }, 200);
    await checkRead(path);
  });

  it("allows partnerships to inspect, preview and import a project plan", async () => {
    const csv = Buffer.from("Milestone,Due date\nTraining complete,2026-11-15\n");
    for (const [action, status] of [["columns", 200], ["preview", 200], ["commit", 201]] as const) {
      const path = `/api/projects/${projectId}/import/${action}`;
      const send = (agent: Agent) => agent.post(path).type("application/octet-stream")
        .set("x-import-filename", "plan.csv")
        .set("x-import-mapping", JSON.stringify({ milestoneTitle: "Milestone", milestoneDueDate: "Due date" }))
        .send(csv);
      await send(admin).expect(403);
      await send(partnership).expect(status);
    }
  });

  it("allows ops to upload evidence while admin can read it", async () => {
    const uploaded = await checkWrite(ops, "post", "/api/storage/upload-url", {
      fileName: "site.png", contentType: "image/png", sizeBytes: 8,
    }, 200);
    await checkWrite(ops, "post", "/api/storage/confirm", {
      blobName: uploaded.body.blobName, fileName: "site.png", contentType: "image/png", sizeBytes: 8,
    }, 200);
    const photos = await admin.get("/api/storage/photos").expect(200);
    expect(photos.body.photos).toContainEqual(expect.objectContaining({ blobName: uploaded.body.blobName }));
  });

  it("reports field errors in the shared shape", async () => {
    const response = await partnership
      .post(`/api/projects/${projectId}/kpis/${kpiId}/target`)
      .send({ targetValue: "700", deadline: "2026-12-31", reason: " " });
    expect(response.status).toBe(400);
    expect(response.body.error).toMatchObject({
      code: "validation_failed",
      fieldErrors: { reason: "Reason for the change is required." },
    });
  });

  it("denies admin writes before parsing JSON", async () => {
    for (const path of ["/api/partners", "/api/programs", `/api/projects/${projectId}/reports`, "/api/storage/upload-url"]) {
      await admin.post(path).type("json").send("{").expect(403);
    }
  });

  it("rejects bodies that are not JSON, and broken JSON", async () => {
    const form = await partnership.post("/api/projects").type("form").send("name=x");
    expect(form.status).toBe(415);
    const broken = await partnership
      .post("/api/projects")
      .set("Content-Type", "application/json")
      .send("{");
    expect(broken.body.error.code).toBe("bad_request");
  });

  it("sets security headers, no CORS headers, and a JSON 404", async () => {
    const response = await request(app).get("/api/nothing").set("Origin", "https://evil.example");
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("not_found");
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(response.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("limits repeated failed sign-ins, even with a made-up X-Forwarded-For", async () => {
    let caller = 0;
    const attempt = () =>
      request(app)
        .post("/api/auth/sign-in/email")
        .set("Origin", ORIGIN)
        .set("X-Forwarded-For", `203.0.113.${(caller += 1)}`)
        .send({ email: "rt-ops@nirman.org", password: "wrong-password" });
    for (let i = 0; i < 3; i += 1) expect((await attempt()).status).toBe(401);
    const blocked = await attempt();
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe("rate_limited");
  });
});
