import { cellText, parseDateOnly, type ReportTable } from "@nirman/shared";
import type { Prisma } from "@prisma/client";
import ExcelJS from "exceljs";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createLogin, signedIn, truncateFixtures, type SignedInClient } from "@/__tests__/http-fixtures";
import { createApp } from "@/app";
import { prisma } from "@/lib/db";
import { resolveReportData } from "@/modules/reports/resolve";

vi.mock("@/modules/storage/blob", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/storage/blob")>()),
  createReadSasUrl: async (path: string) => ({ url: `https://blob.test/${path}`, expiresAt: "" }),
}));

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
    for (const [type, achieved] of [["ACTIVITY", "18"], ["OUTPUT", "40"], ["OUTCOME", "115"]] as const) {
      const kpi = await prisma.kpi.create({ data: {
        projectId: sharedProject, name: type, unit: "participants", type, aggregation: "CUMULATIVE",
        commitments: { create: { version: 1, targetValue: "100", deadline: period.periodEnd, reason: "Initial target", changedById: staffId } },
      } });
      await prisma.submission.create({ data: {
        ...period, projectId: sharedProject, submittedById: outsideLogin.id,
        kpiValues: { create: [{ kpiId: kpi.id, value: achieved }] },
        reviews: { create: { reviewerId: staffId, decision: "APPROVED" } },
      } });
      await prisma.submission.create({ data: {
        ...period, projectId: sharedProject, submittedById: outsideLogin.id,
        kpiValues: { create: [{ kpiId: kpi.id, value: "999" }] },
      } });
    }
    for (const [amount, approved] of [["500.00", false], ["50.10", true]] as const) {
      await prisma.expenseEntry.create({ data: {
        projectId: sharedProject, recordedById: outsideLogin.id, amount,
        spentOn: period.periodStart, description: "Training",
        checks: approved ? { create: { checkerId: staffId, decision: "VERIFIED" } } : undefined,
      } });
    }
    for (const report of [
      { id: sharedReport, projectId: sharedProject, versionNo: 1, issued: true },
      { id: northReport, projectId: northProject, versionNo: 1, issued: true },
      { id: unissuedReport, projectId: sharedProject, versionNo: 2, issued: false },
    ]) {
      const { issued, ...snapshot } = report;
      const data = await resolveReportData(snapshot.projectId, period);
      data.edits = {
        title: "Training progress", summary: "The frozen summary.",
        hiddenSections: ["milestones"],
        sectionNotes: { funding: "Internal grant amount 2500.75", money: "Internal receipts note" },
      };
      await prisma.reportSnapshot.create({
        data: {
          ...snapshot, ...period, templateVersion: data.templateVersion, dataJson: data as unknown as Prisma.InputJsonValue,
          pdfBlobKey: `reports/${report.id}.pdf`, generatedById: staffId,
          issue: issued ? { create: { issuedById: staffId } } : undefined,
        },
      });
    }
    // Evidence added after freezing appears only in the live view, and only with approval and consent.
    for (const [id, approved, consent] of [["consented", true, true], ["private", true, false], ["pending", false, true]] as const) {
      await prisma.submission.create({ data: {
        ...period, projectId: sharedProject, submittedById: outsideLogin.id,
        reviews: approved ? { create: { reviewerId: staffId, decision: "APPROVED" } } : undefined,
        evidence: { create: {
          id, uploadedById: outsideLogin.id, blobKey: `uploads/${id}.png`, fileName: `${id}.png`,
          consentForReports: consent, contentType: "image/png", sizeBytes: 100,
        } },
      } });
    }
    await prisma.project.update({ where: { id: sharedProject }, data: { name: "Updated project name" } });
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
    await request(app).get(reportPath(sharedReport)).expect(401);
    await outsideStaff.get(reportPath(sharedReport)).expect(403);
    await south.get(`${listing}?projectId=${northProject}&limit=invalid`).expect(403);
    const projectReports = await north.get(`${listing}?projectId=${northProject}&limit=1`).expect(200);
    expect(projectReports.body).toMatchObject({ reports: [{ id: northReport }], page: { total: 1, nextCursor: null } });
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
        south.get(path), south.get(`${path}/download`), south.get(`${path}/thread`),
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
    expect(project.body.project).toMatchObject({ id: sharedProject, money: null, photos: [{ id: "consented" }] });
    expect(project.body.project.photos).toHaveLength(1);
    expect(overview.body.projects).toEqual(expect.arrayContaining([expect.objectContaining({
      id: sharedProject,
      latestReport: expect.objectContaining({ id: sharedReport }),
      indicators: [
        expect.objectContaining({ type: "ACTIVITY", achieved: "18", percentOfTarget: 18 }),
        expect.objectContaining({ type: "OUTCOME", achieved: "115", percentOfTarget: 115 }),
        expect.objectContaining({ type: "OUTPUT", achieved: "40", percentOfTarget: 40 }),
      ],
    })]));
    expect(overview.body.reportActions).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: sharedReport, acknowledgedAt: null, questionStatus: "none" }),
    ]));

    const reader = await north.get(reportPath(sharedReport)).expect("Cache-Control", "private, no-store").expect(200);
    expect(reader.body.report).toMatchObject({
      title: "Training progress", summary: "The frozen summary.", projectName: "Jointly funded project",
      photos: { items: [] }, questionStatus: "none",
      sections: expect.arrayContaining([
        expect.objectContaining({ key: "funding", note: null, columns: ["Partner", "Grant"], rows: [[northPartner.name, northGrant.title]] }),
      ]),
    });
    const keys = reader.body.report.sections.map((section: ReportTable) => section.key);
    expect(keys).toEqual(["funding", "kpis", "notes"]);
    expect(reader.text).not.toMatch(/2500\.75|500\.25|350\.75|Internal receipts note|South Foundation|blobKey|donor-partnership-manager/);
    const kpis = reader.body.report.sections.find((section: ReportTable) => section.key === "kpis") as ReportTable;
    expect(kpis.rows.map((row) => cellText(row[4]))).toEqual(["18", "115", "40"]);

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
    expect(project.body.project.money).toMatchObject({ allocated: "500.25", received: "100.50", spent: "50.10" });
    const reader = await south.get(reportPath(sharedReport)).expect(200);
    const amounts = reader.body.report.sections.find((section: ReportTable) => section.key === "money") as ReportTable;
    expect(amounts.rows.map((row) => [cellText(row[0]), cellText(row[2])]).slice(0, 2)).toEqual([
      [`${southPartner.name}: ${southGrant.title}`, "100.50"], ["Total received", "100.50"],
    ]);
    expect(reader.text).not.toMatch(/2500\.75|350\.75|North Foundation/);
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

    const waitingList = await north.get(`${donorPath}/reports?projectId=${sharedProject}`).expect(200);
    expect(waitingList.body.reports).toMatchObject([{ id: sharedReport, questionStatus: "awaiting_reply" }]);
    const waitingOverview = await north.get(`${donorPath}/overview`).expect(200);
    expect(waitingOverview.body.reportActions.map((report: { id: string }) => report.id)).not.toContain(sharedReport);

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
    const repliedOverview = await north.get(`${donorPath}/overview`).expect(200);
    expect(repliedOverview.body.reportActions).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: sharedReport, questionStatus: "reply_available" }),
    ]));
    const reader = await north.get(path).expect(200);
    expect(reader.body.report).toMatchObject({ questionStatus: "reply_available", thread: thread.body });
    const otherReader = await south.get(path).expect(200);
    expect(otherReader.body.report).toMatchObject({ questionStatus: "none", thread: { messages: [], acknowledgements: [] } });
    const otherThread = await south.get(`${path}/thread`).expect(200);
    expect(otherThread.body).toEqual({ funderName: southPartner.name, acknowledgements: [], messages: [] });
    const listing = await south.get(`${donorPath}/reports`).expect(200);
    expect(listing.body.reports).toMatchObject([{ id: sharedReport, acknowledgedAt: null, messageCount: 0, questionStatus: "none" }]);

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

  it("keeps same-name funders and grants separated in frozen report amounts", async () => {
    await prisma.partner.create({
      data: {
        name: southPartner.name,
        grants: { create: {
          title: southGrant.title, totalAmount: "7654.32", startDate: period.periodStart,
          funding: { create: { projectId: sharedProject, amount: "500.25" } },
        } },
      },
    });
    const data = await resolveReportData(sharedProject, period);
    const snapshot = await prisma.reportSnapshot.create({
      data: {
        projectId: sharedProject, ...period, versionNo: 3,
        templateVersion: data.templateVersion, dataJson: data as unknown as Prisma.InputJsonValue,
        pdfBlobKey: "reports/duplicate-names.pdf", generatedById: staffId,
        issue: { create: { issuedById: staffId } },
      },
    });
    const reader = await south.get(reportPath(snapshot.id)).expect(200);
    expect(reader.text).not.toContain("7654.32");
    expect(reader.body.report.sections).toEqual(expect.arrayContaining([
      expect.objectContaining({ key: "funding", rows: [] }),
    ]));
    const amount = reader.body.report.sections.find((section: ReportTable) => section.key === "money") as ReportTable;
    expect(amount.rows.map((row) => cellText(row[0])).filter((label) => label.includes(southPartner.name))).toHaveLength(1);
  });
});
