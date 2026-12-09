import { fileURLToPath } from "node:url";
import { parseDateOnly, REPORT_GRID_COLUMNS, type ReportStatusGrid, type Role } from "@nirman/shared";
import { hashPassword } from "better-auth/crypto";
import ExcelJS from "exceljs";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "@/app";
import { prisma } from "@/lib/db";
import { runReminders } from "@/modules/notifications/reminders";
import { loadReportStatusGrid } from "../status-grid";

const path = "/api/reports/status-grid";
const fy = "2025-26";
const app = createApp();
const roles = { admin: "admin", owner: "partnership", other: "partnership", ops: "ops", field: "field" } satisfies Record<string, Role>;
type Actor = keyof typeof roles;
const users = new Map<Actor, { id: string; name: string; role: Role; email: string }>();
const cookies = new Map<Actor, string>();
const date = parseDateOnly;

const monthly = "r7c-monthly";
const quarterly = "r7c-quarterly";
const yearly = "r7c-yearly";
const baseDates = { startDate: date("2025-04-01"), endDate: date("2026-03-31") };

async function reset() {
  await prisma.$executeRaw`TRUNCATE TABLE "partner", "user", "program_template" RESTART IDENTITY CASCADE`;
}

beforeAll(async () => {
  await reset();
  const password = "ReportGridFixturePassword123!";
  const credential = await hashPassword(password);
  for (const [actor, role] of Object.entries(roles) as [Actor, Role][]) {
    const id = `r7c-${actor}`;
    const user = { id, role, email: `${id}@example.org`, name: `Example ${actor}` };
    users.set(actor, user);
    await prisma.user.create({
      data: { ...user, emailVerified: true, accounts: { create: { id, accountId: id, providerId: "credential", password: credential } } },
    });
    const login = await request(app).post("/api/auth/sign-in/email")
      .set("Origin", process.env.BETTER_AUTH_URL || "http://localhost:3000")
      .send({ email: user.email, password }).expect(200);
    const headers = login.headers["set-cookie"] as unknown as string[];
    const session = headers.find((value) => value.includes("better-auth.session_token="));
    expect(session).toBeDefined();
    cookies.set(actor, session!.split(";")[0]!);
  }

  const createdById = users.get("owner")!.id;
  const education = await prisma.programTemplate.create({ data: { id: "r7c-education", name: "Education" } });
  const health = await prisma.programTemplate.create({ data: { id: "r7c-health", name: "Health" } });
  await prisma.project.createMany({ data: [
    { id: monthly, name: "Example Learning Rooms", programTemplateId: education.id, code: "R7C-M", createdById, ...baseDates },
    { id: quarterly, name: "Example Mobile Clinics", programTemplateId: health.id, code: "R7C-Q", createdById, ...baseDates },
    { id: yearly, name: "Example Skills Studios", code: "R7C-Y", createdById, ...baseDates, endDate: date("2025-05-31") },
  ] });
  await prisma.projectMember.createMany({ data: [
    { projectId: monthly, userId: createdById, role: "PARTNERSHIP_MANAGER" },
    { projectId: monthly, userId: users.get("ops")!.id, role: "OPS_MANAGER" },
    { projectId: monthly, userId: users.get("other")!.id, role: "VIEWER" },
    { projectId: quarterly, userId: users.get("other")!.id, role: "PARTNERSHIP_MANAGER" },
  ] });
  const grant = await prisma.donorGrant.create({
    data: {
      id: "r7c-grant", title: "Example grant", totalAmount: 1000, startDate: date("2025-04-15"),
      partner: { create: { name: "Example Foundation" } },
    },
  });
  await prisma.projectFunding.create({ data: { projectId: quarterly, grantId: grant.id, amount: 1000 } });
  // Hold the effective dates after the fixture year so the reminder job does not backfill seeded obligations.
  const updatedAt = date("2026-12-01");
  await prisma.reportCadence.createMany({ data: [
    { projectId: monthly, frequency: "MONTHLY", dayOfPeriod: 10, updatedAt },
    { grantId: grant.id, frequency: "QUARTERLY", dayOfPeriod: 10, updatedAt },
    { projectId: yearly, frequency: "YEARLY", dayOfPeriod: 10, updatedAt },
  ] });

  const kind = await prisma.reportKind.findUniqueOrThrow({ where: { key: "PROGRESS" } });
  const obligation = (id: string, projectId: string, starts: string, ends: string, due: string) => ({
    id, projectId, kindId: kind.id, createdById, periodStart: date(starts), periodEnd: date(ends), dueOn: date(due),
  });
  await prisma.reportDue.createMany({ data: [
    obligation("r7c-sent", monthly, "2025-04-01", "2025-04-30", "2025-05-10"),
    obligation("r7c-draft", monthly, "2025-05-01", "2025-05-31", "2025-06-10"),
    { ...obligation("r7c-cancelled", monthly, "2025-06-01", "2025-06-30", "2025-07-10"), cancelledAt: date("2025-06-01") },
    { ...obligation("r7c-q1", quarterly, "2025-04-15", "2025-06-30", "2025-07-10"), grantId: grant.id },
    { ...obligation("r7c-q4", quarterly, "2026-01-01", "2026-03-31", "2026-04-10"), grantId: grant.id },
    obligation("r7c-year-end", yearly, "2025-04-01", "2025-05-31", "2025-06-10"),
  ] });
  const snapshot = (id: string, projectId: string, starts: string, ends: string) => ({
    id, projectId, periodStart: date(starts), periodEnd: date(ends), versionNo: 1, generatedById: createdById,
    dataJson: {}, templateVersion: "r7c-fixture", pdfBlobKey: "synthetic.pdf",
  });
  await prisma.reportSnapshot.createMany({ data: [
    { ...snapshot("r7c-workflow-sent", monthly, "2025-04-01", "2025-04-30"), status: "SENT", sentToDonorAt: date("2025-05-08") },
    { ...snapshot("r7c-workflow-draft", monthly, "2025-05-01", "2025-05-31"), status: "DRAFT" },
    { ...snapshot("r7c-partial", quarterly, "2025-05-01", "2025-06-30"), status: "SENT", sentToDonorAt: date("2025-07-03") },
    snapshot("r7c-legacy", yearly, "2025-04-01", "2025-05-31"),
  ] });
  await prisma.reportIssue.create({ data: { snapshotId: "r7c-legacy", issuedById: createdById, issuedAt: date("2025-06-03") } });
}, 20_000);

afterAll(async () => {
  await reset();
  await prisma.$disconnect();
});

const get = (actor: Actor) => request(app).get(path).set("Cookie", cookies.get(actor)!);

describe("report status grid", () => {
  it("uses reporting periods and full report coverage across monthly, quarterly and clipped yearly cadences", async () => {
    const { grid } = await loadReportStatusGrid(users.get("admin")!, { fy }, date("2025-07-10"));
    const [month, quarter, annual] = [monthly, quarterly, yearly].map((id) => grid.rows.find((row) => row.projectId === id)!.cells);
    expect(Object.keys(month)).toEqual(REPORT_GRID_COLUMNS);
    expect(month.Apr).toEqual({ status: "SENT", sentOn: "2025-05-08" });
    expect(month.May).toEqual({ status: "OVERDUE", dueOn: "2025-06-10" });
    expect(month.Jun.status).toBe("NOT_APPLICABLE");
    expect(month.Q1.status).toBe("NOT_APPLICABLE");
    expect(quarter.Q1).toEqual({ status: "DUE", dueOn: "2025-07-10" });
    expect(quarter.Q4).toEqual({ status: "DUE", dueOn: "2026-04-10" });
    expect(quarter.Jun.status).toBe("NOT_APPLICABLE");
    expect(annual.Annual).toEqual({ status: "SENT", sentOn: "2025-06-03" });
    expect(annual.May.status).toBe("NOT_APPLICABLE");
  });

  it("returns only scoped rows and filters by vertical name or ID and manager", async () => {
    const response = await get("owner").query({ fy, vertical: "education", partnershipManagerId: users.get("owner")!.id }).expect(200);
    expect(response.headers["cache-control"]).toBe("private, no-store");
    const grid: ReportStatusGrid = response.body;
    expect(grid.rows.map(({ projectId }) => projectId)).toEqual([monthly]);
    expect(grid.verticals.map(({ name }) => name)).toEqual(["Education"]);
    expect(grid.partnershipManagers.map(({ id }) => id)).toEqual([users.get("owner")!.id]);
    expect((await get("owner").query({ fy, vertical: "r7c-health" }).expect(200)).body.rows).toEqual([]);
    expect((await get("other").query({ fy }).expect(200)).body.rows.map(({ projectId }: { projectId: string }) => projectId)).toEqual([quarterly]);
    expect((await get("admin").query({ fy }).expect(200)).body.rows).toHaveLength(3);
  });

  it("denies unauthenticated and field users and rejects invalid queries", async () => {
    await request(app).get(path).query({ fy }).expect(401);
    await get("field").query({ fy }).expect(403);
    await get("field").query({ fy, format: "xlsx" }).expect(403);
    await get("owner").query({ fy: "2025-27" }).expect(400);
    await get("owner").query({ fy, unexpected: "value" }).expect(400);
    await get("owner").query({ fy, vertical: ["Education", "Health"] }).expect(400);
  });

  it("exports a scoped Excel sheet with tracker columns, status values and notes", async () => {
    const response = await get("owner").query({ fy, format: "xlsx" }).buffer(true)
      .parse((stream, callback) => {
        const chunks: Buffer[] = [];
        stream.on("data", (chunk: Buffer) => chunks.push(chunk));
        stream.on("end", () => callback(null, Buffer.concat(chunks)));
      }).expect(200);
    expect(response.headers["content-disposition"]).toContain('reports-status-2025-26.xlsx');
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(response.body);
    const sheet = book.getWorksheet("Reports Status")!;
    expect(sheet.actualRowCount).toBe(2);
    expect(sheet.getRow(1).values).toEqual(expect.arrayContaining(["Corporate", "Project", "Partnerships Manager", "March Monthly Report", "Q4 Report", "Annual Report"]));
    expect(sheet.getCell("D2").value).toBe("Example Learning Rooms");
    expect(sheet.getCell("H2").value).toBe("Yes");
    expect(sheet.getCell("H2").note).toContain("Sent");
    expect(sheet.getCell("I2").value).toBe("No");
    expect(sheet.getCell("J2").value).toBe("Not Applicable");
  });

  it("runs 7-day, 2-day, and overdue alerts from the existing job and deduplicates retries", async () => {
    for (const day of ["2025-06-03", "2025-06-08", "2025-06-11", "2025-06-12"]) {
      await runReminders(date(day), () => undefined);
    }
    const notices = await prisma.notification.findMany({
      where: { dedupeKey: { startsWith: "report-due:r7c-draft:" } },
      select: { userId: true, url: true, dedupeKey: true },
    });
    expect(notices).toHaveLength(6);
    for (const stage of ["due-in-7", "due-in-2", "overdue"]) {
      expect(notices.filter(({ dedupeKey }) => dedupeKey.endsWith(`:${stage}`)).map(({ userId }) => userId).sort())
        .toEqual([users.get("ops")!.id, users.get("owner")!.id].sort());
    }
    expect(notices.every(({ url }) => url === "/reports?fy=2025-26")).toBe(true);
    expect(await prisma.notification.count({
      where: { OR: ["sent", "cancelled", "year-end"].map((kind) => ({ dedupeKey: { startsWith: `report-due:r7c-${kind}:` } })) },
    })).toBe(0);
    expect(await prisma.auditLog.count({ where: { entityId: "r7c-draft", action: "remind" } })).toBe(3);
  });

  it("includes a synthetic fixture covering the requested tracker tabs and columns", async () => {
    const book = new ExcelJS.Workbook();
    await book.xlsx.readFile(fileURLToPath(new URL("../__fixtures__/synthetic-tracker.xlsx", import.meta.url)));
    expect(book.worksheets.map(({ name }) => name)).toEqual([
      "Master Dashboard", "Reports Status",
      ...["Edu", "Health", "DEIHIC", "DR", "Environment", "Skills"].flatMap((name) => [`${name} - Dashboard`, `${name} - Detailed Projects`]),
    ]);
    const sheet = book.getWorksheet("Reports Status")!;
    expect(sheet.getCell("H1").value).toBe("April Monthly Report");
    expect(sheet.getCell("U1").value).toBe("Annual Report");
    expect(sheet.getCell("C2").value).toBe("Example Funder 1");
    expect(sheet.getCell("D2").value).toBe("Example Learning Rooms");
  });
});
