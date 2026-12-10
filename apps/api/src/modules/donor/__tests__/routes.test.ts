import { parseDateOnly } from "@nirman/shared";
import type { Prisma } from "@prisma/client";
import ExcelJS from "exceljs";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createLogin, signedIn, truncateFixtures, type SignedInClient } from "@/__tests__/http-fixtures";
import { createApp } from "@/app";
import { prisma } from "@/lib/db";
import { resolveReportData } from "@/modules/reports/resolve";

const app = createApp();
const donorPath = "/api/donor";
const staffId = "donor-partnership-manager";
const northContact = "donor-north-contact";
const southContact = "donor-south-contact";
const sharedProject = "donor-shared-project";
const northProject = "donor-north-project";
const sharedReport = "donor-shared-report";
const northReport = "donor-north-report";
const unissuedReport = "donor-unissued-report";
const northPartner = { id: "donor-north", name: "North Foundation" };
const southPartner = { id: "donor-south", name: "South Foundation" };
const northGrant = { id: "donor-north-grant", title: "North Grant", totalAmount: "2500.75" };
const southGrant = { id: "donor-south-grant", title: "South Grant", totalAmount: "1500.50" };
const period = { periodStart: parseDateOnly("2025-01-01"), periodEnd: parseDateOnly("2025-01-31") };

const reportPath = (id: string) => `${donorPath}/reports/${id}`;

async function downloadWorkbook(client: SignedInClient) {
  const result = await client.get(`${reportPath(sharedReport)}/download?format=xlsx`)
    .responseType("blob")
    .expect("Content-Type", /spreadsheetml/)
    .expect("Cache-Control", "private, no-store")
    .expect(200);
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(result.body);
  return book;
}

describe("donor routes (HTTP and Postgres)", () => {
  let north: SignedInClient;
  let south: SignedInClient;
  let staff: SignedInClient;
  let outsideStaff: SignedInClient;

  beforeAll(async () => {
    await truncateFixtures();
    const staffLogin = await createLogin("partnership", staffId);
    const outsideLogin = await createLogin("partnership", "donor-outside-staff");
    const northLogin = await createLogin("donor", northContact);
    const southLogin = await createLogin("donor", southContact);
    await prisma.partner.create({ data: {
      ...northPartner,
      grants: { create: { ...northGrant, startDate: period.periodStart } },
      contacts: { create: { userId: northContact, canSeeFinancials: false } },
    } });
    await prisma.partner.create({ data: {
      ...southPartner,
      grants: { create: { ...southGrant, startDate: period.periodStart } },
      contacts: { create: { userId: southContact, canSeeFinancials: true } },
    } });
    for (const project of [
      { id: sharedProject, code: "DONOR-1", name: "Jointly funded project", grantIds: [northGrant.id, southGrant.id] },
      { id: northProject, code: "DONOR-2", name: "North-only project", grantIds: [northGrant.id] },
    ]) {
      const { grantIds, ...identity } = project;
      await prisma.project.create({
        data: {
          ...identity, createdById: staffId, startDate: period.periodStart, endDate: parseDateOnly("2025-12-31"),
          members: { create: { userId: staffId, role: "PARTNERSHIP_MANAGER" } },
          funding: { create: grantIds.map((grantId) => ({ grantId, amount: "500.25" })) },
        },
      });
    }
    await prisma.fundReceipt.createMany({ data: [
      { grantId: northGrant.id, projectId: sharedProject, amount: "350.75", receivedOn: period.periodStart, recordedById: staffId },
      { grantId: southGrant.id, projectId: sharedProject, amount: "100.50", receivedOn: period.periodStart, recordedById: staffId },
    ] });
    for (const report of [
      { id: sharedReport, projectId: sharedProject, versionNo: 1, issued: true },
      { id: northReport, projectId: northProject, versionNo: 1, issued: true },
      { id: unissuedReport, projectId: sharedProject, versionNo: 2, issued: false },
    ]) {
      const { issued, ...snapshot } = report;
      const data = await resolveReportData(snapshot.projectId, period);
      await prisma.reportSnapshot.create({
        data: {
          ...snapshot, ...period, templateVersion: data.templateVersion, dataJson: data as unknown as Prisma.InputJsonValue,
          pdfBlobKey: `reports/${report.id}.pdf`, generatedById: staffId,
          issue: issued ? { create: { issuedById: staffId } } : undefined,
        },
      });
    }
    north = await signedIn(app, northLogin.email);
    south = await signedIn(app, southLogin.email);
    staff = await signedIn(app, staffLogin.email);
    outsideStaff = await signedIn(app, outsideLogin.email);
  });

  afterAll(async () => {
    await truncateFixtures();
    await prisma.$disconnect();
  });

  it("lists only issued reports on funded projects and forbids direct access to the rest", async () => {
    const listing = `${donorPath}/reports`;
    await request(app).get(listing).expect(401);
    await outsideStaff.get(listing).expect(403);
    const northList = await north.get(listing).expect(200);
    expect(northList.body.reports.map((row: { id: string }) => row.id).sort()).toEqual([northReport, sharedReport]);
    const southList = await south.get(listing).expect(200);
    expect(southList.body).toMatchObject({ reports: [{ id: sharedReport }], page: { total: 1 } });
    await south.get(`${donorPath}/projects/${northProject}`).expect(403);
    await south.get(`${reportPath(northReport)}/download?format=csv`).expect(403);
    const invalidFormat = await south.get(`${reportPath(sharedReport)}/download?format=csv`).expect(400);
    expect(invalidFormat.body.error.code).toBe("validation_failed");

    for (const id of [northReport, unissuedReport, "unknown-report"]) {
      const path = reportPath(id);
      for (const request of [
        south.get(`${path}/download`), south.get(`${path}/thread`),
        south.post(`${path}/acknowledge`).send({}), south.post(`${path}/messages`).send({}),
      ]) {
        const result = await request.expect(403);
        expect(result.body.error).toEqual({ code: "forbidden", message: "This report has not been shared with you." });
      }
    }
    await south.delete(reportPath(sharedReport)).expect(403);
  });

  it("redacts amounts from the portal and report for contacts without financial access", async () => {
    const overview = await north.get(`${donorPath}/overview`).expect(200);
    expect(overview.body).toMatchObject({
      canSeeFinancials: false, grants: [{ id: northGrant.id, amountCommitted: null }],
    });
    const project = await north.get(`${donorPath}/projects/${sharedProject}`).expect(200);
    expect(project.body.project).toMatchObject({ id: sharedProject, money: null });

    const workbook = await downloadWorkbook(north);
    expect(workbook.getWorksheet("Grant")?.getSheetValues().slice(1)).toEqual([
      [undefined, "Partner", "Grant"],
      [undefined, northPartner.name, northGrant.title],
    ]);
    expect(workbook.worksheets.map((sheet) => sheet.name)).not.toContain("Grant and funding");
    expect(workbook.worksheets.some((sheet) => /^(Funds received|Spending)/.test(sheet.name))).toBe(false);
    await north.get(`${reportPath(sharedReport)}/download`).expect("Content-Type", /application\/pdf/).expect(200);
  });

  it("shows a finance-enabled contact only their own grant and receipts in the export", async () => {
    const project = await south.get(`${donorPath}/projects/${sharedProject}`).expect(200);
    expect(project.body.project.money).toMatchObject({ allocated: "500.25", received: "100.50" });
    const workbook = await downloadWorkbook(south);
    const funding = workbook.getWorksheet("Grant and funding");
    expect(funding?.getRow(2).values).toEqual([undefined, southPartner.name, southGrant.title, "INR", 1500.5, 500.25]);
    expect(funding?.rowCount).toBe(2);
    const receipts = workbook.worksheets.find((sheet) => sheet.name.startsWith("Funds received"));
    expect(receipts?.getColumn(1).values).toEqual([
      undefined, "Grant", `${southPartner.name}: ${southGrant.title}`,
      "Total received", "Total spent", "Balance (received minus spent)",
    ]);
    expect(receipts?.getCell("C3").value).toBe(100.5);
  });

  it("acknowledges once, audits questions and keeps each partner's conversation private", async () => {
    const path = reportPath(sharedReport);
    await north.post(`${path}/acknowledge`).send({ note: "Read and received" }).expect(201, { created: true });
    await north.post(`${path}/acknowledge`).send({ note: "Retry" }).expect(200, { created: false });
    const acknowledgements = await prisma.reportAcknowledgement.findMany({ where: { snapshotId: sharedReport } });
    expect(acknowledgements).toMatchObject([{ userId: northContact, partnerId: northPartner.id, note: "Read and received" }]);
    const acknowledgementId = acknowledgements[0]!.id;
    const question = await north.post(`${path}/messages`).send({ body: "When is the next update?" }).expect(201);

    const staffPath = `/api/reports/${sharedReport}`;
    await outsideStaff.get(`${staffPath}/threads`).expect(403);
    await outsideStaff.post(`${staffPath}/replies`).send({ partnerId: northPartner.id, body: "Outside reply" }).expect(403);
    const reply = await staff.post(`${staffPath}/replies`)
      .send({ partnerId: northPartner.id, body: "Next month." }).expect(201);

    const thread = await north.get(`${path}/thread`).expect(200);
    expect(thread.body).toMatchObject({
      funderName: northPartner.name,
      acknowledgements: [{ note: "Read and received" }],
      messages: [
        { id: question.body.id, body: "When is the next update?", fromFunder: true },
        { id: reply.body.id, body: "Next month.", fromFunder: false, authorName: "Nirmaan team" },
      ],
    });
    const otherThread = await south.get(`${path}/thread`).expect(200);
    expect(otherThread.body).toEqual({ funderName: southPartner.name, acknowledgements: [], messages: [] });
    const listing = await south.get(`${donorPath}/reports`).expect(200);
    expect(listing.body.reports).toMatchObject([{ id: sharedReport, acknowledgedAt: null, messageCount: 0 }]);

    const entries = await prisma.auditLog.findMany({
      where: { entityId: { in: [acknowledgementId, question.body.id, reply.body.id] } },
      select: { actorId: true, entityType: true, action: true },
    });
    expect(entries).toHaveLength(3);
    expect(entries).toEqual(expect.arrayContaining([
      { actorId: northContact, entityType: "report_acknowledgement", action: "acknowledge" },
      { actorId: northContact, entityType: "report_message", action: "create" },
      { actorId: staffId, entityType: "report_message", action: "create" },
    ]));
  });
});
