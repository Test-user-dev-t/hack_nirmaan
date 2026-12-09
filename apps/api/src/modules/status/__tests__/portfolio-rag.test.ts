import { hashPassword } from "better-auth/crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type ActivityState, type Role } from "@nirman/shared";
import { createApp } from "@/app";
import { prisma } from "@/lib/db";
import { today } from "@/modules/projects/today";

const app = createApp();
const route = "/api/portfolio/rag";
const roles = { admin: "admin", partner: "partnership", ops: "ops", viewer: "ops", donor: "donor", field: "field" } satisfies Record<string, Role>;
type Person = keyof typeof roles;
const personId = (person: Person) => `rag-${person}`;
const cookies = new Map<Person, string>();
const get = (person: Person, path = route) => request(app).get(path).set("Cookie", cookies.get(person)!);
const reset = () => prisma.$executeRaw`TRUNCATE TABLE "partner", "user", "program_template" RESTART IDENTITY CASCADE`;
const asOf = today();

function day(offset: number): Date {
  return new Date(asOf.getTime() + offset * 86_400_000);
}

async function createProject(id: string, name: string, programTemplateId?: string, donor?: string, district?: string) {
  return prisma.project.create({ data: {
    id,
    code: id.toUpperCase(),
    name,
    programTemplateId,
    startDate: day(-30),
    endDate: day(90),
    createdById: personId("partner"),
    funding: donor ? { create: { grantId: donor, amount: "0.00" } } : undefined,
    sites: district ? { create: [{ name: "Sample North", district }, { name: "Sample South", district }] } : undefined,
    milestones: { create: { id: `${id}-m`, title: "Delivery", targetDate: day(90) } },
  } });
}

async function activity(projectId: string, id: string, title: string, start: number, end: number, archivedAt?: Date) {
  return prisma.activity.create({ data: {
    id, title, milestoneId: `${projectId}-m`, startDate: day(start), dueDate: day(end), archivedAt,
  } });
}

async function update(projectId: string, activityId: string, state: ActivityState, offset: number) {
  return prisma.submission.create({ data: {
    projectId,
    periodStart: day(-30),
    periodEnd: day(offset),
    submittedAt: day(offset),
    submittedById: personId("ops"),
    activityStates: { create: { activityId, state } },
  } });
}

beforeAll(async () => {
  await reset();
  const password = "PortfolioTest123!";
  const hashed = await hashPassword(password);
  for (const [person, role] of Object.entries(roles) as [Person, Role][]) {
    const id = personId(person);
    const email = `${id}@example.org`;
    await prisma.user.create({ data: {
      id, email, name: person, role,
      accounts: { create: { id: `account-${id}`, accountId: id, providerId: "credential", password: hashed } },
    } });
    const origin = process.env.BETTER_AUTH_URL || "http://localhost:3000";
    const signedIn = await request(app).post("/api/auth/sign-in/email").set("Origin", origin).send({ email, password });
    expect(signedIn.status).toBe(200);
    const headers: unknown = signedIn.headers["set-cookie"];
    const cookie = Array.isArray(headers) && headers.find((value): value is string =>
      typeof value === "string" && value.includes("better-auth.session_token="));
    if (!cookie) throw new Error("Missing session cookie.");
    cookies.set(person, cookie.split(";")[0]!);
  }

  const education = await prisma.programTemplate.create({ data: { name: "Holistic Education" } });
  const health = await prisma.programTemplate.create({ data: { name: "Health" } });
  for (const [id, name] of [["pine", "Example Pine Trust"], ["oak", "Example Oak Trust"]]) {
    await prisma.partner.create({ data: {
      id, name,
      grants: { create: { id: `${id}-grant`, title: "Sample grant", totalAmount: "0.00", startDate: day(-30) } },
    } });
  }
  await createProject("rag-red", "Sample Reading Rooms", education.id, "pine-grant", "Example District");
  await createProject("rag-amber", "Sample Book Clubs", education.id, "pine-grant", "Example District");
  await createProject("rag-green", "Sample Clinics", health.id, "oak-grant", "Other District");
  await createProject("rag-completed", "Sample Health Camps", health.id, "oak-grant", "Other District");
  await createProject("rag-unknown", "Sample Unplanned Project");
  const archivedSite = await prisma.site.create({ data: {
    projectId: "rag-red", name: "Retired Sample Site", district: "Archived District", archivedAt: day(-1),
  } });
  await prisma.projectMember.createMany({ data: [
    { projectId: "rag-red", userId: personId("ops"), role: "OPS_MANAGER" },
    { projectId: "rag-green", userId: personId("ops"), role: "VIEWER" },
    { projectId: "rag-red", userId: personId("viewer"), role: "VIEWER", siteId: archivedSite.id },
  ] });

  await activity("rag-red", "red", "Open sample reading room", -20, -2);
  await activity("rag-red", "red-completed", "Deliver sample books", -20, -5);
  await activity("rag-amber", "amber", "Open sample book club", -3, 14);
  await activity("rag-green", "green", "Prepare sample clinic", -3, 20);
  await activity("rag-green", "archived", "Retired sample line item", -15, -7, day(-1));
  await activity("rag-completed", "completed", "Run sample camp", -20, -5);

  await update("rag-red", "red", "IN_PROGRESS", -1);
  await update("rag-red", "red-completed", "COMPLETED", -3);
  await update("rag-amber", "amber", "IN_PROGRESS", -1);
  await update("rag-green", "green", "NOT_STARTED", -2);
  await update("rag-green", "green", "IN_PROGRESS", -1);
  await update("rag-completed", "completed", "COMPLETED", -4);
}, 20_000);

afterAll(async () => {
  await reset();
  await prisma.$disconnect();
});

describe("GET /api/portfolio/rag (PostgreSQL)", () => {
  it("groups each project once, rolls up line items and exposes the matching reasons", async () => {
    const response = await get("admin");
    expect(response.status).toBe(200);
    expect(response.body.asOf).toBe(asOf.toISOString().slice(0, 10));
    expect(response.body.verticals).toEqual(expect.arrayContaining([
      { vertical: "Education", counts: { RED: 1, AMBER: 1, GREEN: 0, COMPLETED: 0, UNKNOWN: 0 } },
      { vertical: "Health", counts: { RED: 0, AMBER: 0, GREEN: 1, COMPLETED: 1, UNKNOWN: 0 } },
      { vertical: "Unassigned", counts: { RED: 0, AMBER: 0, GREEN: 0, COMPLETED: 0, UNKNOWN: 1 } },
    ]));
    expect(response.body.projects).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "rag-red", status: "RED", districts: ["Example District"], canOpenProject: true, attention: [
        { id: "red", status: "RED", title: "Open sample reading room", site: null, reasons: ["Didn't end on time"] },
      ] }),
      expect.objectContaining({ id: "rag-amber", status: "AMBER", attention: [
        { id: "amber", status: "AMBER", title: "Open sample book club", site: null, reasons: ["Due within 14 days"] },
      ] }),
      expect.objectContaining({ id: "rag-green", status: "GREEN", attention: [] }),
    ]));
  });

  it("combines vertical, donor and district filters for Partnership across projects", async () => {
    const response = await get("partner").query({ vertical: "EDUCATION", donor: "pine", district: "example district" });
    expect(response.status).toBe(200);
    expect(response.body.verticals).toHaveLength(1);
    expect(response.body.projects).toMatchObject([
      { id: "rag-amber", canOpenProject: false },
      { id: "rag-red", canOpenProject: false },
    ]);
    expect((await get("partner").query({ donor: "Example Pine Trust", district: "Other District" })).body.projects).toEqual([]);
  });

  it("scopes rows, counts and filter options to memberships for Operations", async () => {
    const response = await get("ops");
    expect(response.status).toBe(200);
    expect(response.body.projects).toMatchObject([{ id: "rag-red", canOpenProject: true }]);
    expect(response.body.filters.donors).toEqual([{ id: "pine", name: "Example Pine Trust" }]);
    expect(response.body.filters.districts).toEqual(["Example District"]);
    const outside = await get("ops").query({ vertical: "Health", donor: "oak" });
    expect(outside.body.projects).toEqual([]);
    expect(outside.body.verticals).toEqual([{ vertical: "Health", counts: { RED: 0, AMBER: 0, GREEN: 0, COMPLETED: 0, UNKNOWN: 0 } }]);
    expect((await get("viewer")).body.projects).toEqual([]);
  });

  it("denies callers without a staff session before validating the query", async () => {
    const invalid = `${route}?district=a&district=b`;
    expect((await request(app).get(invalid)).status).toBe(401);
    expect((await get("donor", invalid)).status).toBe(403);
    expect((await get("field", invalid)).status).toBe(403);
    expect((await get("ops", invalid)).status).toBe(400);
    expect((await get("ops").query({ unexpected: "filter" })).status).toBe(400);
  });
});
