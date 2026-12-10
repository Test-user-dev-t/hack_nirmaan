import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "@/app";
import { prisma } from "@/lib/db";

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
  let partnership: Agent;
  let outsider: Agent;
  let ops: Agent;
  let projectId: string;
  let kpiId: string;

  beforeAll(async () => {
    await truncateAll();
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

    const project = await partnership.post("/api/projects").send({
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

    const milestone = await partnership
      .post(`/api/projects/${projectId}/milestones`)
      .send({ title: "Launch", targetDate: "2026-06-01" });
    expect(milestone.status).toBe(201);

    const kpi = await partnership.post(`/api/projects/${projectId}/kpis`).send({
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

    const change = await partnership
      .post(`/api/projects/${projectId}/kpis/${kpiId}/target`)
      .send({ targetValue: "650", deadline: "2026-12-31", reason: "Two more schools" });
    expect(change.body).toEqual({ version: 2 });

    const detail = await ops.get(`/api/projects/${projectId}`);
    expect(detail.body.project).toMatchObject({
      code: "RT-1",
      startDate: "2026-01-01",
      partners: ["Route Partner"],
      kpis: [{ milestoneTitle: "Launch", current: { version: 2, targetValue: "650" } }],
    });
    expect((await ops.get("/api/projects")).body.projects).toHaveLength(1);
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

  it("validates portfolio filters after checking the session and scopes all counts to visible projects", async () => {
    const path = "/api/projects";
    expect((await request(app).get(path).query({ health: "invalid" })).status).toBe(401);
    for (const query of [{ health: "invalid" }, { sort: "invalid" }, { programId: "p".repeat(65) }, { cursor: "invalid" }]) {
      const response = await ops.get(path).query(query);
      expect(response.status).toBe(400);
      expect(response.body.error.fieldErrors).toHaveProperty(Object.keys(query)[0]!);
    }

    const response = await ops.get(path).query({ q: "RT-1", sort: "health" });
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      projects: [{ code: "RT-1", health: expect.any(String), programme: null }],
      page: { total: 1, nextCursor: null },
    });
    const outside = await outsider.get(path).query({ q: "RT-1", limit: 1 });
    expect(outside.status).toBe(200);
    expect(outside.body).toEqual({
      projects: [],
      programmes: [],
      page: { total: 0, limit: 1, nextCursor: null },
      healthCounts: { overdue: 0, stale: 0, behind_plan: 0, on_track: 0 },
    });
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

    const created = await ops.post(path).send(body);
    expect(created.status).toBe(201);
    expect((await partnership.get(path)).body.submissions).toMatchObject([{ state: "submitted" }]);
    const one = await partnership.get(`${path}/${created.body.id}`);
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
    expect((await partnership.post(reviewPath).send({ decision: "APPROVED" })).status).toBe(201);
    const detail = await ops.get(`${path}/${created.body.id}`);
    expect(detail.body.submission).toMatchObject({ state: "approved", reviews: [{ decision: "APPROVED" }] });

    const comments = `/api/projects/${projectId}/comments`;
    expect((await outsider.get(comments)).status).toBe(403);
    const note = await ops.post(comments).send({ body: "Blocked", isBlocker: true, submissionId: created.body.id });
    expect(note.status).toBe(201);
    expect((await partnership.post(`${comments}/${note.body.id}/resolve`)).status).toBe(200);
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
  });

  it("guards partner and grant routes by role", async () => {
    expect((await ops.get("/api/partners")).status).toBe(403);
    expect((await ops.post("/api/partners").send({ name: "X" })).status).toBe(403);
    const created = await partnership.post("/api/partners").send({ name: "New partner" });
    expect(created.status).toBe(201);
    const bad = await partnership.post(`/api/partners/${created.body.id}/grants`).send({ title: "G", totalAmount: "-1", startDate: "2026-01-01" });
    expect(bad.body.error.fieldErrors.totalAmount).toMatch(/number of 0 or more/);
    expect((await partnership.put(`/api/partners/${created.body.id}`).send({ name: "Renamed" })).status).toBe(200);
    expect((await partnership.get("/api/grants/missing")).status).toBe(404);
  });

  it("guards money routes: outsiders cannot read, ops cannot record receipts", async () => {
    const path = `/api/projects/${projectId}/money`;
    expect((await outsider.get(path)).status).toBe(403);
    expect((await ops.get(path)).body).toMatchObject({ received: "0.00", spent: "0.00" });
    expect((await ops.post(`${path}/receipts`).send({ grantId: "x", amount: "1", receivedOn: "2026-01-01" })).status).toBe(403);
    const spend = await ops.post(`${path}/expenses`).send({ category: "Travel", description: "Bus", amount: "12.50", spentOn: "2026-01-02" });
    expect(spend.status).toBe(201);
    expect((await ops.get(path)).body.spent).toBe("12.50");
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
