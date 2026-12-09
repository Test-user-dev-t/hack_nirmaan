import { hashPassword } from "better-auth/crypto";
import ExcelJS from "exceljs";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { parseDateOnly, toDateOnly, type Role } from "@nirman/shared";
import { createApp } from "@/app";
import { prisma } from "@/lib/db";
import { today } from "@/modules/projects/today";
import { scheduledReportPeriods } from "../cadence";
import { remindReportDues, runReportMaintenance } from "../reminders";

const blobs = vi.hoisted(() => new Map<string, Buffer>());
vi.mock("@/modules/storage/blob", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/modules/storage/blob")>(),
  uploadBlob: async (key: string, body: Buffer) => void blobs.set(key, body),
  deleteBlob: async (key: string) => void blobs.delete(key),
  downloadBlob: async (key: string) => {
    const blob = blobs.get(key);
    if (!blob) throw new Error(`Missing test Blob ${key}`);
    return blob;
  },
}));

const app = createApp();
const roles = { admin: "admin", ops: "ops", partnership: "partnership", outsider: "partnership", otherOps: "ops" } satisfies Record<string, Role>;
type Actor = keyof typeof roles;
const cookies = new Map<Actor, string>();
const actorId = (actor: Actor) => `r4-${actor}`;
const email = (actor: Actor) => `${actorId(actor).toLowerCase()}@example.org`;
const projectId = "r4-project";
const otherId = "r4-other";
const milestoneId = "r4-milestone";
const grantId = "r4-grant";
const projectReports = `/api/projects/${projectId}/reports`;
const projectCadence = `${projectReports}/cadence`;
const grantCadence = `/api/grants/${grantId}/report-cadence`;
const importPath = `/api/projects/${projectId}/import/line-items`;
const period = { periodStart: "2025-01-01", periodEnd: "2025-01-31" };
const shift = (date: Date, days: number) => new Date(date.getTime() + days * 86_400_000);
const call = (actor: Actor, method: "get" | "post" | "put" | "patch" | "delete", path: string) =>
  request(app)[method](path).set("Cookie", cookies.get(actor)!);

async function reset() {
  await prisma.$executeRaw`TRUNCATE TABLE "partner", "user", "team" RESTART IDENTITY CASCADE`;
}

beforeAll(async () => {
  await reset();
  const password = "R4IntegrationPassword123!";
  const credential = await hashPassword(password);
  for (const [actor, role] of Object.entries(roles) as [Actor, Role][]) {
    const id = actorId(actor);
    await prisma.user.create({
      data: {
        id, role, email: email(actor), name: actor, emailVerified: true,
        accounts: { create: { id, accountId: id, providerId: "credential", password: credential } },
      },
    });
    const response = await request(app).post("/api/auth/sign-in/email")
      .set("Origin", process.env.BETTER_AUTH_URL || "http://localhost:3000")
      .send({ email: email(actor), password }).expect(200);
    const headers = response.headers["set-cookie"] as unknown as string[];
    const session = headers.find((header) => header.includes("better-auth.session_token="));
    expect(session).toBeDefined();
    cookies.set(actor, session!.split(";")[0]!);
  }

  const now = today();
  for (const id of [projectId, otherId]) {
    await prisma.project.create({
      data: { id, code: id, name: id, startDate: shift(now, -3), endDate: shift(now, 80), createdById: actorId("partnership") },
    });
  }
  await prisma.projectMember.createMany({ data: [
    { projectId, userId: actorId("ops"), role: "OPS_MANAGER" },
    { projectId, userId: actorId("partnership"), role: "PARTNERSHIP_MANAGER" },
    { projectId: otherId, userId: actorId("outsider"), role: "PARTNERSHIP_MANAGER" },
  ] });
  await prisma.milestone.create({ data: { id: milestoneId, projectId, title: "Delivery plan", targetDate: shift(now, 10) } });
  await prisma.partner.create({
    data: { name: "R4 funder", grants: { create: { id: grantId, title: "Grant", totalAmount: 2000, startDate: shift(now, -5) } } },
  });
  await prisma.projectFunding.create({ data: { projectId, grantId, amount: 1000 } });
}, 20_000);

afterAll(async () => {
  await reset();
  await prisma.$disconnect();
});

describe("R4 API routes", () => {
  it("allows only admin to list, create, read, change and delete teams and manage staff profiles", async () => {
    const body = { name: "Delivery Pune", role: "ops" };
    for (const actor of ["ops", "outsider"] as const) {
      await call(actor, "get", "/api/teams").expect(403);
      await call(actor, "post", "/api/teams").send(body).expect(403);
    }
    const created = await call("admin", "post", "/api/teams").send(body).expect(201);
    const id: string = created.body.team.id;
    const path = `/api/teams/${id}`;
    await call("admin", "post", "/api/teams").send(body).expect(409);
    const list = await call("admin", "get", "/api/teams?role=ops&limit=1&q=Pune").expect(200);
    expect(list.body.teams).toEqual([created.body.team]);
    for (const actor of ["ops", "outsider"] as const) {
      await call(actor, "get", path).expect(403);
      await call(actor, "patch", path).send({ name: "Delivery Nagpur" }).expect(403);
      await call(actor, "delete", path).expect(403);
    }
    const read = await call("admin", "get", path).expect(200);
    expect(read.body.team).toEqual(created.body.team);
    await call("admin", "patch", path).send({ name: "Delivery Nagpur" }).expect(200);

    const assignment = `/api/people/${actorId("ops")}/team`;
    const update = { teamId: id, jobTitle: "Area coordinator" };
    for (const actor of ["ops", "outsider"] as const) {
      await call(actor, "get", assignment).expect(403);
      await call(actor, "patch", assignment).send(update).expect(403);
    }
    await call("admin", "patch", `/api/people/${actorId("partnership")}/team`).send(update).expect(400);
    await call("admin", "patch", assignment).send(update).expect(200);
    const profile = await call("admin", "get", assignment).expect(200);
    expect(profile.body).toEqual({ userId: actorId("ops"), ...update });
    const people = await call("admin", "get", "/api/people").expect(200);
    expect(people.body.staff).toContainEqual(expect.objectContaining({ id: actorId("ops"), ...update }));
    await call("admin", "patch", assignment).send({ jobTitle: "Program lead" }).expect(200);
    await call("admin", "delete", path).expect(409);
    await call("admin", "patch", path).send({ role: "partnership" }).expect(409);
    await call("admin", "patch", assignment).send({ teamId: null, jobTitle: null }).expect(200);
    await call("admin", "delete", path).expect(204);
    expect(await prisma.auditLog.count({ where: { entityType: "team", entityId: id } })).toBe(3);
    expect(await prisma.auditLog.count({ where: { entityType: "user", entityId: actorId("ops"), action: "assign" } })).toBe(3);
  });

  it("moves approved report data through immutable versions with role and project checks on every action", async () => {
    await call("outsider", "get", `${projectReports}/workflow`).expect(403);
    await call("partnership", "post", `${projectReports}/draft`).send(period).expect(403);
    await call("otherOps", "post", `${projectReports}/draft`).send(period).expect(403);
    await call("admin", "post", `${projectReports}/draft`).send(period).expect(403);
    await call("ops", "post", `${projectReports}/draft`).send({ ...period, extra: true }).expect(400);
    for (const approved of [true, false]) {
      await prisma.submission.create({
        data: {
          projectId, submittedById: actorId("ops"), periodStart: parseDateOnly(period.periodStart),
          periodEnd: parseDateOnly(period.periodEnd), notes: approved ? "Approved work" : "Pending work",
          ...(approved ? { reviews: { create: { reviewerId: actorId("partnership"), decision: "APPROVED" } } } : {}),
        },
      });
    }
    const draft = await call("ops", "post", `${projectReports}/draft`).send(period).expect(201);
    const draftId: string = draft.body.id;
    expect(draft.body).toMatchObject({ status: "DRAFT", versionNo: 1, draftedById: actorId("ops") });
    const detail = await call("ops", "get", `${projectReports}/${draftId}`).expect(200);
    await call("outsider", "get", `${projectReports}/${draftId}`).expect(403);
    await call("admin", "get", `${projectReports}/${draftId}`).expect(200);
    expect(detail.body.report.data.approvedSubmissions).toBe(1);
    expect(detail.body.report.data.notes.map((note: { text: string }) => note.text)).toEqual(["Approved work"]);
    await call("ops", "get", `${projectReports}/${draftId}/download`).expect(409);
    await call("partnership", "post", `/api/reports/${draftId}/issue`).send({}).expect(409);
    await call("partnership", "post", `/api/reports/${draftId}/submit`).send({}).expect(403);
    await call("otherOps", "post", `/api/reports/${draftId}/submit`).send({}).expect(403);
    await call("admin", "post", `/api/reports/${draftId}/submit`).send({}).expect(403);
    const submitted = await call("ops", "post", `/api/reports/${draftId}/submit`).send({}).expect(201);
    const submittedId: string = submitted.body.id;
    expect(submitted.body).toMatchObject({ status: "SUBMITTED", versionNo: 2 });
    await call("ops", "post", `/api/reports/${draftId}/submit`).send({}).expect(409);
    await call("ops", "post", `/api/reports/${submittedId}/finalise`).send({}).expect(403);
    await call("outsider", "post", `/api/reports/${submittedId}/finalise`).send({}).expect(403);
    await call("admin", "post", `/api/reports/${submittedId}/finalise`).send({}).expect(403);
    const attempts = await Promise.all([1, 2].map(() =>
      call("partnership", "post", `/api/reports/${submittedId}/finalise`).send({}),
    ));
    expect(attempts.map(({ status }) => status).sort()).toEqual([201, 409]);
    const final = attempts.find(({ status }) => status === 201)!;
    expect(final.body).toMatchObject({ status: "FINALISED", versionNo: 3 });
    const finalId: string = final.body.id;
    expect(blobs.size).toBe(1);
    const sentToDonorAt = new Date(Date.now() - 1000).toISOString();
    await call("ops", "post", `/api/reports/${finalId}/sent`).send({ sentToDonorAt }).expect(403);
    await call("outsider", "post", `/api/reports/${finalId}/sent`).send({ sentToDonorAt }).expect(403);
    await call("admin", "post", `/api/reports/${finalId}/sent`).send({ sentToDonorAt }).expect(403);
    await call("partnership", "post", `/api/reports/${finalId}/sent`).send({ sentToDonorAt: "tomorrow" }).expect(400);
    const sent = await call("partnership", "post", `/api/reports/${finalId}/sent`).send({ sentToDonorAt }).expect(201);
    expect(sent.body).toMatchObject({ status: "SENT", versionNo: 4, sentToDonorAt });
    expect(await prisma.reportIssue.findUniqueOrThrow({ where: { snapshotId: sent.body.id } })).toMatchObject({ issuedAt: new Date(sentToDonorAt) });
    const history = await prisma.reportSnapshot.findMany({ where: { projectId }, orderBy: { versionNo: "asc" } });
    expect(history.map((row) => row.status)).toEqual(["DRAFT", "SUBMITTED", "FINALISED", "SENT"]);
    expect(history[2]?.pdfBlobKey).toBe(history[3]?.pdfBlobKey);
    expect(await prisma.auditLog.count({ where: { entityType: "report_snapshot" } })).toBe(4);
    const workflow = await call("admin", "get", `${projectReports}/workflow?status=SENT`).expect(200);
    expect(workflow.body.reports).toEqual([sent.body]);
    await call("ops", "get", `${projectReports}/workflow`).expect(200);
    await call("outsider", "get", `${projectReports}/${sent.body.id}/download`).expect(403);
    await call("admin", "get", `${projectReports}/${sent.body.id}/download`).expect(200);
    const download = await call("ops", "get", `${projectReports}/${sent.body.id}/download`).expect(200);
    expect(download.headers["content-disposition"]).toContain("-v3.pdf");
  });

  it("generates project and grant dues once and replaces future automatic commitments when cadence changes", async () => {
    await call("outsider", "get", projectCadence).expect(403);
    await call("ops", "put", projectCadence).send({ frequency: "MONTHLY", dayOfPeriod: 31 }).expect(403);
    await call("outsider", "put", projectCadence).send({ frequency: "MONTHLY", dayOfPeriod: 31 }).expect(403);
    await call("partnership", "put", projectCadence).send({ frequency: "MONTHLY", dayOfPeriod: 32 }).expect(400);
    const project = await call("partnership", "put", projectCadence).send({ frequency: "MONTHLY", dayOfPeriod: 31 }).expect(200);
    expect(project.body.duesCreated).toBeGreaterThan(0);
    await call("partnership", "post", projectReports).send(period).expect(409);
    const projectRead = await call("ops", "get", projectCadence).expect(200);
    expect(projectRead.body.cadence).toEqual(project.body.cadence);
    const replay = await call("partnership", "put", projectCadence).send({ frequency: "MONTHLY", dayOfPeriod: 31 }).expect(200);
    expect(replay.body.duesCreated).toBe(0);
    await call("partnership", "put", projectCadence).send({ frequency: "MONTHLY", dayOfPeriod: 1 }).expect(200);
    const replaced = await prisma.reportDue.count({ where: { projectId, grantId: null, cancelledAt: { not: null } } });
    expect(replaced).toBe(project.body.duesCreated);

    await call("outsider", "get", grantCadence).expect(403);
    await call("outsider", "put", grantCadence).send({ frequency: "YEARLY", dayOfPeriod: 2 }).expect(403);
    await call("ops", "put", grantCadence).send({ frequency: "YEARLY", dayOfPeriod: 2 }).expect(403);
    const grant = await call("partnership", "put", grantCadence).send({ frequency: "YEARLY", dayOfPeriod: 2 }).expect(200);
    const grantRead = await call("partnership", "get", grantCadence).expect(200);
    expect(grantRead.body.cadence).toEqual(grant.body.cadence);
    expect(await prisma.reportDue.count({ where: { projectId, grantId } })).toBe(grant.body.duesCreated);
    await prisma.projectFunding.create({ data: { grantId, projectId: otherId, amount: 100 } });
    await call("partnership", "put", grantCadence).send({ frequency: "MONTHLY", dayOfPeriod: 2 }).expect(403);
    const maintenance = await runReportMaintenance(today());
    expect(maintenance.duesCreated).toBeGreaterThan(0);
    expect(await prisma.reportDue.count({ where: { grantId, projectId: otherId } })).toBe(maintenance.duesCreated);
  });

  it("previews an Excel plan and commits only valid rows as activities and pending progress", async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Line items");
    sheet.addRow(["Title", "Owner email", "Start", "End", "Budget", "Status"]);
    sheet.getRow(3).values = ["Book classrooms", email("ops"), parseDateOnly("2025-01-09"), parseDateOnly("2025-01-22"), "123456789012.10", "Completed"];
    sheet.addRow(["Collect feedback", email("otherOps"), "2025-02-01", "2025-02-15", "200", "In progress"]);
    const input = async () => ({
      milestoneId, fileName: "line-items.xlsx", contentBase64: Buffer.from(await workbook.xlsx.writeBuffer()).toString("base64"),
    });
    const bad = await input();
    await call("partnership", "post", `${importPath}/preview`).send(bad).expect(403);
    await call("otherOps", "post", `${importPath}/commit`).send(bad).expect(403);
    await call("otherOps", "post", `${importPath}/preview`).send(bad).expect(403);
    await call("partnership", "post", `${importPath}/commit`).send(bad).expect(403);
    const preview = await call("ops", "post", `${importPath}/preview`).send(bad).expect(200);
    expect(preview.body).toMatchObject({ validCount: 1, invalidCount: 1, rows: [
      { rowNumber: 3, errors: [] }, { rowNumber: 4, errors: ["Owner must be an active member of this project."] },
    ] });
    await call("ops", "post", `${importPath}/commit`).send(bad).expect(400);
    expect(await prisma.activity.count({ where: { milestoneId } })).toBe(0);

    sheet.getCell("B4").value = email("ops").toUpperCase();
    const good = await input();
    const result = await call("ops", "post", `${importPath}/commit`).send(good).expect(201);
    expect(result.body.activitiesCreated).toBe(2);
    const activity = await prisma.activity.findFirstOrThrow({ where: { milestoneId, title: "Book classrooms" } });
    expect(activity.ownerId).toBe(actorId("ops"));
    expect(activity.budgetAmount?.toFixed(2)).toBe("123456789012.10");
    expect(toDateOnly(activity.startDate!)).toBe("2025-01-09");
    const submission = await prisma.submission.findUniqueOrThrow({
      where: { id: result.body.submissionId }, include: { reviews: true, activityStates: true },
    });
    expect(submission.reviews).toEqual([]);
    expect(submission.activityStates.map(({ state }) => state).sort()).toEqual(["COMPLETED", "IN_PROGRESS"]);
    expect(await prisma.auditLog.count({ where: { entityType: "activity", action: "import_create" } })).toBe(2);
    await call("ops", "post", `${importPath}/commit`).send(good).expect(400);
    expect(await prisma.activity.count({ where: { milestoneId } })).toBe(2);
  });
});

describe("R4 report maintenance", () => {
  it("clamps due dates and clips quarterly and yearly periods to the tracked dates", () => {
    const start = parseDateOnly("2024-01-15");
    const end = parseDateOnly("2024-04-10");
    const labels = (frequency: "MONTHLY" | "QUARTERLY" | "YEARLY") =>
      scheduledReportPeriods({ frequency, dayOfPeriod: 31 }, start, end)
        .map((row) => [row.periodStart, row.periodEnd, row.dueOn].map(toDateOnly));
    expect(labels("MONTHLY")[0]).toEqual(["2024-01-15", "2024-01-31", "2024-02-29"]);
    expect(labels("QUARTERLY")).toEqual([["2024-01-15", "2024-03-31", "2024-04-30"], ["2024-04-01", "2024-04-10", "2024-05-31"]]);
    expect(labels("YEARLY")).toEqual([["2024-01-15", "2024-04-10", "2024-05-31"]]);
  });

  it("reminds both teams seven and two days out and once overdue, and skips cancelled and met dues", async () => {
    const date = parseDateOnly("2025-03-01");
    const kind = await prisma.reportKind.findUniqueOrThrow({ where: { key: "PROGRESS" } });
    const all = {
      projectId, kindId: kind.id, createdById: actorId("partnership"), dueOn: date,
      periodStart: parseDateOnly("2025-02-01"), periodEnd: parseDateOnly("2025-02-28"),
    };
    await prisma.reportDue.createMany({ data: [
      { ...all, id: "r4-upcoming" },
      { ...all, id: "r4-cancelled", cancelledAt: new Date(), cancelledById: actorId("partnership"), cancelReason: "Cancelled" },
      { ...all, id: "r4-met", periodStart: parseDateOnly(period.periodStart), periodEnd: parseDateOnly(period.periodEnd) },
    ] });
    await remindReportDues(shift(date, -7));
    await remindReportDues(shift(date, -2));
    await remindReportDues(shift(date, -2));
    await remindReportDues(shift(date, 1));
    await remindReportDues(shift(date, 2));
    const notifications = await prisma.notification.findMany({
      where: { dedupeKey: { in: ["report-due:r4-upcoming:due-in-7", "report-due:r4-upcoming:due-in-2", "report-due:r4-upcoming:overdue"] } },
    });
    expect(notifications.map(({ userId }) => userId).sort()).toEqual([
      actorId("ops"), actorId("ops"), actorId("ops"), actorId("partnership"), actorId("partnership"), actorId("partnership"),
    ]);
    expect(await prisma.notification.count({ where: { OR: [
      { dedupeKey: { startsWith: "report-due:r4-cancelled:" } },
      { dedupeKey: { startsWith: "report-due:r4-met:" } },
    ] } })).toBe(0);
    expect(await prisma.auditLog.count({ where: { entityId: "r4-upcoming", action: "remind" } })).toBe(3);
  });
});
