import { readFile } from "node:fs/promises";
import ExcelJS from "exceljs";
import { hashPassword } from "better-auth/crypto";
import request from "supertest";
import { afterAll, beforeAll, expect, it } from "vitest";
import type { WorkbookCommit, WorkbookPreview } from "@nirman/shared";
import { createApp } from "@/app";
import { prisma } from "@/lib/db";

const app = createApp();
const fixture = new URL("../__fixtures__/synthetic-tracker.xlsx", import.meta.url);
const base = "/api/imports/workbook";
const actors = {
  partnership: { role: "partnership", name: "Alex Sample" },
  outsider: { role: "partnership", name: "Robin Outside" },
  ops: { role: "ops", name: "June Example" },
  admin: { role: "admin", name: "Kit Admin" },
  field: { role: "field", name: "Morgan Field" },
};

type Actor = keyof typeof actors;
const id = (actor: Actor) => `r7a-${actor}`;
const cookies = new Map<Actor, string>();
const post = (actor: Actor, action: string) =>
  request(app).post(`${base}/${action}`).set("Cookie", cookies.get(actor)!);
const reset = () => prisma.$executeRaw`TRUNCATE TABLE "partner", "user", "program_template" RESTART IDENTITY CASCADE`;

const fileName = "synthetic-tracker.xlsx";
let upload: { fileName: string; contentBase64: string };

beforeAll(async () => {
  await reset();
  upload = { fileName, contentBase64: (await readFile(fixture)).toString("base64") };
  const password = "FixturePassword123!";
  const hashed = await hashPassword(password);
  for (const actor of Object.keys(actors) as Actor[]) {
    const email = `${id(actor)}@example.org`;
    const userId = id(actor);
    await prisma.user.create({ data: {
      id: userId, email, ...actors[actor],
      accounts: { create: { id: `account-${userId}`, accountId: userId, providerId: "credential", password: hashed } },
    } });
    const response = await request(app).post("/api/auth/sign-in/email")
      .set("Origin", process.env.BETTER_AUTH_URL ?? "http://localhost:3000").send({ email, password }).expect(200);
    const cookiesSent: unknown = response.headers["set-cookie"];
    const cookie = Array.isArray(cookiesSent) && cookiesSent.find((value): value is string =>
      typeof value === "string" && value.includes("better-auth.session_token="));
    if (!cookie) throw new Error("Sign-in did not set a session cookie.");
    cookies.set(actor, cookie.split(";")[0]!);
  }
}, 15_000);

afterAll(async () => {
  await reset();
  await prisma.$disconnect();
});

it("validates request bodies, empty query strings and session/role before reading workbook contents", async () => {
  for (const action of ["preview", "commit"]) {
    await request(app).post(`${base}/${action}`).send(upload).expect(401);
    for (const actor of ["ops", "admin", "field"] as const) {
      await post(actor, action).send(upload).expect(403);
      await post(actor, action).send({ unexpected: "invalid body" }).expect(403);
    }
    await post("partnership", `${action}?unknown=true`).send(upload).expect(400);
    await post("partnership", action).send({ ...upload, projects: [] }).expect(400);
    await post("partnership", action).send({ ...upload, contentBase64: "!!!" }).expect(400);
    await post("partnership", action).type("text/plain").send("not JSON").expect(415);
  }
});

it("previews without writes and commits atomically, deduplicates retries, and rejects an unrelated partnership user", async () => {
  const response = await post("partnership", "preview").send(upload).expect(200);
  const preview = response.body as WorkbookPreview;
  expect(preview).toMatchObject({ errorCount: 0, monthUpdateCount: 9, donors: ["Paper Kite Foundation", "Northstar Sample Trust"] });
  expect(preview.projects[0]?.people).toContainEqual({ field: "Project lead", name: "June Example", matchedName: "June Example" });
  expect(preview.unmatchedPeople).toContainEqual(expect.objectContaining({ field: "Finance POC", name: "Riley Placeholder" }));
  expect(await prisma.project.count()).toBe(0);
  expect(await prisma.auditLog.count()).toBe(0);

  const [first, second] = await Promise.all([
    post("partnership", "commit").send(upload).expect(200),
    post("partnership", "commit").send({ ...upload, fileName: "same-input.xlsx" }).expect(200),
  ]);
  const commits = [first.body, second.body] as WorkbookCommit[];
  expect(commits.find(({ importId }) => importId)).toMatchObject({
    donorsCreated: 2, projectsCreated: 7, projectsUpdated: 0, lineItemsCreated: 7, lineItemsUpdated: 0, notesCreated: 9,
  });
  expect(commits.find(({ importId }) => !importId)).toMatchObject({
    donorsCreated: 0, projectsCreated: 0, projectsUpdated: 0, lineItemsCreated: 0, lineItemsUpdated: 0, notesCreated: 0,
  });
  expect(await prisma.project.count()).toBe(7);
  expect(await prisma.site.count()).toBe(7);
  expect(await prisma.interaction.count()).toBe(9);
  expect(await prisma.activity.count()).toBe(7);
  expect(await prisma.submission.count()).toBe(0);
  const project = await prisma.project.findFirstOrThrow({
    where: { sites: { some: { name: "Maple Site" } } },
    include: {
      funding: { include: { grant: { include: { partner: true } } } }, sites: true, members: true,
      interactions: { orderBy: { occurredAt: "asc" } }, milestones: { include: { activities: true } },
    },
  });
  expect(project).toMatchObject({
    vertical: "Education", mouDuration: "April 2025 - March 2026", status: "ACTIVE",
    sites: [{ state: "Telangana" }],
    interactions: [
      { type: "NOTE", occurredAt: new Date("2025-04-01"), summary: "Supplies delivered." },
      { type: "NOTE", occurredAt: new Date("2025-05-01"), summary: "Staff orientation finished." },
    ],
  });
  expect(project.funding[0]?.amount.toFixed(2)).toBe("0.00");
  expect(project.funding[0]?.grant).toMatchObject({ currency: "INR", partner: { name: "Paper Kite Foundation" } });
  expect(project.members.map(({ userId }) => userId).sort()).toEqual([id("ops"), id("partnership")]);
  expect(project.milestones[0]?.activities[0]).toMatchObject({
    ownerId: id("ops"), siteId: project.sites[0]?.id, workbookDetails: { status: "BLOCKED" },
  });

  const audit = await prisma.auditLog.groupBy({ by: ["entityType"], _count: true });
  expect(Object.fromEntries(audit.map(({ entityType, _count }) => [entityType, _count]))).toEqual({
    activity: 7, donor_grant: 7, interaction: 9, milestone: 7, partner: 2, project: 7,
    project_funding: 7, project_member: 14, site: 7, spreadsheet_import: 1,
  });
  for (const action of ["preview", "commit"]) await post("outsider", action).send(upload).expect(403);

  const book = new ExcelJS.Workbook();
  await book.xlsx.readFile(fixture.pathname);
  const dashboard = book.getWorksheet("Education - Dashboard")!;
  const detailed = book.getWorksheet("Education - Detailed Projects")!;
  dashboard.getCell("E2").value = "Changed District";
  detailed.getCell("L2").value = "Corrected delivery update.";
  const corrected = { fileName, contentBase64: Buffer.from(await book.xlsx.writeBuffer()).toString("base64") };
  const correctedResult = await post("partnership", "commit").send(corrected).expect(200);
  expect(correctedResult.body).toMatchObject({ projectsCreated: 0, projectsUpdated: 1, lineItemsUpdated: 0, notesCreated: 1 });
  const aprilNotes = await prisma.interaction.findMany({ where: { projectId: project.id, occurredAt: new Date("2025-04-01") } });
  expect(aprilNotes.map(({ summary }) => summary)).toEqual(expect.arrayContaining(["Supplies delivered.", "Corrected delivery update."]));
  expect(aprilNotes).toHaveLength(2);

  dashboard.getCell("N2").value = "Mar 26 - Apr 25";
  const invalid = { fileName, contentBase64: Buffer.from(await book.xlsx.writeBuffer()).toString("base64") };
  const invalidPreview = await post("partnership", "preview").send(invalid).expect(200);
  expect(invalidPreview.body).toMatchObject({ errorCount: 1 });
  await post("partnership", "commit").send(invalid).expect(400);
  expect(await prisma.interaction.count()).toBe(10);
  expect(await prisma.auditLog.count({ where: { entityType: "spreadsheet_import" } })).toBe(2);
}, 20_000);

it("reuses an authorised legacy donor, single-site project and activity", async () => {
  const startDate = new Date("2025-04-01");
  const endDate = new Date("2026-03-31");
  const partner = await prisma.partner.create({ data: { name: "Legacy Sample Trust" } });
  const grant = await prisma.donorGrant.create({
    data: { partnerId: partner.id, title: "Existing funding", totalAmount: "500.00", startDate, endDate },
  });
  const legacy = await prisma.project.create({
    data: {
      code: "TEST-LEGACY-IMPORT", name: "Example legacy project", createdById: id("partnership"), startDate, endDate,
      sites: { create: { name: "Legacy Site" } },
      members: { create: { userId: id("partnership"), role: "PARTNERSHIP_MANAGER" } },
      funding: { create: { grantId: grant.id, amount: "500.00" } },
    },
    include: { sites: true },
  });
  const milestone = await prisma.milestone.create({ data: { projectId: legacy.id, title: "Existing milestone", targetDate: endDate } });
  const activity = await prisma.activity.create({
    data: { milestoneId: milestone.id, siteId: legacy.sites[0]?.id, title: "Prepare the site", budgetAmount: "123.50" },
  });
  const book = new ExcelJS.Workbook();
  book.addWorksheet("Edu - Dashboard").addRows([
    ["Donor", "Project", "Site", "MoU duration", "Status"],
    ["legacy sample trust", "Example Legacy Project", "LEGACY SITE", "April 2025 - March 2026", "Active"],
  ]);
  book.addWorksheet("Edu - Detailed Projects").addRows([
    ["Donor", "Project", "Site", "Line item", "Start date", "End date", "Apr-25"],
    ["Legacy Sample Trust", "Example Legacy Project", "Legacy Site", "prepare the site", "01/04/2025", "05/04/2025", "Preparation began."],
  ]);
  const workbook = { fileName, contentBase64: Buffer.from(await book.xlsx.writeBuffer()).toString("base64") };

  for (const action of ["preview", "commit"]) await post("outsider", action).send(workbook).expect(403);

  const response = await post("partnership", "commit").send(workbook).expect(200);
  expect(response.body).toMatchObject({ donorsCreated: 0, projectsCreated: 0, projectsUpdated: 1, lineItemsCreated: 0, lineItemsUpdated: 1, notesCreated: 1 });
  const updated = await prisma.activity.findUniqueOrThrow({ where: { id: activity.id } });
  expect(updated.budgetAmount?.toFixed(2)).toBe("123.50");
  expect(await prisma.projectFunding.count({ where: { projectId: legacy.id } })).toBe(1);
  expect(await prisma.interaction.count({ where: { activityId: activity.id } })).toBe(1);
});
