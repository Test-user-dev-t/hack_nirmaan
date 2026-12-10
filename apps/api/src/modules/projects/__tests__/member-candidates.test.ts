import { hashPassword } from "better-auth/crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { ProjectMemberCandidatesResponse, Role } from "@nirman/shared";
import { createApp } from "@/app";
import { prisma } from "@/lib/db";

const app = createApp();
const origin = process.env.BETTER_AUTH_URL || "http://localhost:3000";
const password = "CandidateTest123!";
const projectId = "candidate-project";
const siteId = "candidate-site";
const path = `/api/projects/${projectId}/members/candidates`;

function account(id: string, name: string, role: Role, disabledAt: Date | null = null) {
  return { id, name, email: `${id}@example.test`, role, disabledAt, emailVerified: true };
}

const admin = account("candidate-admin", "Anjum Rao", "admin");
const partnership = account("candidate-partnership", "Priya Kapoor", "partnership");
const ops = account("candidate-ops", "Omar Shah", "ops");
const outsider = account("candidate-outsider", "Pooja Shah", "partnership");
const otherOps = account("candidate-other-ops", "Uma Rao", "ops");
const fieldOne = account("candidate-field-one", "Asha Shah", "field");
const fieldTwo = account("candidate-field-two", "Asha Shah", "field");
const disabledAt = new Date("2026-12-01");

async function signIn(user: ReturnType<typeof account>) {
  const agent = request.agent(app);
  await agent.post("/api/auth/sign-in/email").set("Origin", origin).send({ email: user.email, password }).expect(200);
  return agent;
}

async function truncateAll(): Promise<void> {
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE "partner", "user" RESTART IDENTITY CASCADE`);
}

describe("project member candidates (real Postgres, real sign-in)", () => {
  let adminAgent: Awaited<ReturnType<typeof signIn>>;
  let partnershipAgent: Awaited<ReturnType<typeof signIn>>;
  let opsAgent: Awaited<ReturnType<typeof signIn>>;
  let outsiderAgent: Awaited<ReturnType<typeof signIn>>;

  beforeAll(async () => {
    await truncateAll();
    await prisma.user.createMany({
      data: [
        admin, partnership, ops, outsider, otherOps, fieldOne, fieldTwo,
        account("candidate-assigned-admin", "Assigned Admin", "admin"),
        account("candidate-assigned-field", "Assigned Field", "field"),
        account("candidate-disabled-admin", "Disabled Admin", "admin", disabledAt),
        account("candidate-disabled-partnership", "Disabled Partnership", "partnership", disabledAt),
        account("candidate-disabled-ops", "Disabled Ops", "ops", disabledAt),
        account("candidate-disabled-field", "Disabled Field", "field", disabledAt),
        account("candidate-donor", "Donor Contact", "donor"),
      ],
    });
    const passwordHash = await hashPassword(password);
    await prisma.account.createMany({
      data: [admin, partnership, ops, outsider].map(({ id }) => ({
        id: `credential-${id}`, accountId: id, providerId: "credential", userId: id, password: passwordHash,
      })),
    });
    await prisma.project.create({
      data: {
        id: projectId, code: "CANDIDATES", name: "Candidate project", createdById: admin.id,
        startDate: new Date("2026-01-01"), endDate: new Date("2027-01-01"),
      },
    });
    await prisma.site.create({ data: { id: siteId, projectId, name: "Candidate site" } });
    await prisma.projectMember.createMany({
      data: [
        { projectId, userId: partnership.id, role: "PARTNERSHIP_MANAGER" },
        { projectId, userId: ops.id, role: "OPS_MANAGER" },
        { projectId, userId: "candidate-assigned-admin", role: "PARTNERSHIP_MANAGER" },
        { projectId, userId: "candidate-assigned-field", role: "FIELD", siteId },
      ],
    });

    [adminAgent, partnershipAgent, opsAgent, outsiderAgent] = await Promise.all(
      [admin, partnership, ops, outsider].map(signIn)
    );
  });

  afterAll(async () => {
    await truncateAll();
    await prisma.$disconnect();
  });

  it("offers unassigned admin and partnership accounts for partnership manager", async () => {
    const response = await adminAgent.get(path).query({ role: "PARTNERSHIP_MANAGER" }).expect(200);
    expect(response.body.candidates).toEqual([
      { id: admin.id, name: admin.name, email: admin.email },
      { id: outsider.id, name: outsider.name, email: outsider.email },
    ]);
    expect(response.body.page).toEqual({ total: 2, limit: 50, nextCursor: null });
  });

  it("offers unassigned admin and ops accounts for operations manager", async () => {
    const response = await partnershipAgent.get(path).query({ role: "OPS_MANAGER" }).expect(200);
    const body: ProjectMemberCandidatesResponse = response.body;
    expect(body.candidates.map(({ id }) => id)).toEqual([admin.id, otherOps.id]);
  });

  it("offers only unassigned active field accounts to operations managers", async () => {
    const response = await opsAgent.get(path).query({ role: "FIELD" }).expect(200);
    const body: ProjectMemberCandidatesResponse = response.body;
    expect(body.candidates.map(({ id }) => id)).toEqual([fieldOne.id, fieldTwo.id]);
  });

  it.each(["PARTNERSHIP_MANAGER", "OPS_MANAGER", "FIELD"])("excludes disabled accounts when searching for %s", async (role) => {
    const response = await adminAgent.get(path).query({ role, q: "Disabled" }).expect(200);
    expect(response.body).toEqual({ candidates: [], page: { total: 0, limit: 50, nextCursor: null } });
  });

  it.each(["PARTNERSHIP_MANAGER", "OPS_MANAGER"])("refuses operations managers asking for %s", async (role) => {
    const response = await opsAgent.get(path).query({ role }).expect(403);
    expect(response.body.error.code).toBe("forbidden");
  });

  it("checks session and project access before validating the query", async () => {
    const anonymous = await request(app).get(path).query({ role: "VIEWER" }).expect(401);
    expect(anonymous.body.error.code).toBe("unauthenticated");
    const outsiderResponse = await outsiderAgent.get(path).query({ role: "FIELD" }).expect(403);
    expect(outsiderResponse.body.error.code).toBe("forbidden");
    await outsiderAgent.get(path).query({ role: "VIEWER" }).expect(403);
  });

  it("validates the project id, role, and shared page inputs", async () => {
    const badId = await adminAgent.get(`/api/projects/${"x".repeat(65)}/members/candidates`).query({ role: "FIELD" }).expect(400);
    expect(badId.body.error.code).toBe("validation_failed");
    for (const [field, query] of [
      ["role", { role: "VIEWER" }],
      ["q", { role: "FIELD", q: "x".repeat(101) }],
      ["limit", { role: "FIELD", limit: 101 }],
      ["cursor", { role: "FIELD", cursor: "invalid" }],
    ] as const) {
      const response = await adminAgent.get(path).query(query).expect(400);
      expect(response.body.error.fieldErrors[field]).toEqual(expect.any(String));
    }
    await adminAgent.get("/api/projects/missing/members/candidates").query({ role: "FIELD" }).expect(404);
  });

  it("searches by name or email and pages results with matching names", async () => {
    const query = { role: "FIELD", q: " ASHA ", limit: 1 };
    const first = await opsAgent.get(path).query(query).expect(200);
    const firstPage: ProjectMemberCandidatesResponse = first.body;
    expect(firstPage.candidates.map(({ id }) => id)).toEqual([fieldOne.id]);
    expect(firstPage.page).toMatchObject({ total: 2, limit: 1, nextCursor: expect.any(String) });

    const second = await opsAgent.get(path).query({ ...query, cursor: firstPage.page.nextCursor }).expect(200);
    const secondPage: ProjectMemberCandidatesResponse = second.body;
    expect(secondPage.candidates.map(({ id }) => id)).toEqual([fieldTwo.id]);
    expect(secondPage.page).toEqual({ total: 2, limit: 1, nextCursor: null });

    const email = await opsAgent.get(path).query({ role: "FIELD", q: "TWO@EXAMPLE" }).expect(200);
    expect(email.body.candidates).toEqual([{ id: fieldTwo.id, name: fieldTwo.name, email: fieldTwo.email }]);
    const wildcard = await opsAgent.get(path).query({ role: "FIELD", q: "%" }).expect(200);
    expect(wildcard.body.candidates).toEqual([]);
  });
});
