import { inflateSync } from "node:zlib";
import ExcelJS from "exceljs";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { parseDateOnly, type ReportData, type Role } from "@nirman/shared";
import { prisma } from "@/lib/db";
import { AuthorizationError, type AuthenticatedUser } from "@/lib/permissions";
import { downloadReport, generateReport, getReport, listReports, previewReport, previewReportPdf } from "../service";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64"
);
const blobs = new Map<string, Buffer>();

// Postgres is real; Blob storage is an in-memory map.
vi.mock("@/modules/storage/blob", () => ({
  uploadBlob: async (name: string, body: Buffer) => void blobs.set(name, body),
  downloadBlob: async (name: string) => {
    const body = blobs.get(name);
    if (!body) throw new Error(`missing blob ${name}`);
    return body;
  },
  deleteBlob: async (name: string) => void blobs.delete(name),
  createReadSasUrl: async (name: string) => ({ url: `https://blob.test/${name}`, expiresAt: "" }),
}));

function user(id: string, role: Role): AuthenticatedUser {
  return { id, role, name: id, email: `${id}@nirman.org` };
}
const admin = user("rp-admin", "admin");
const partnership = user("rp-part", "partnership");
const ops = user("rp-ops", "ops");
const outsider = user("rp-out", "partnership");
const P = "rp-project";
const MAY = { periodStart: "2026-05-01", periodEnd: "2026-05-31" };

async function truncateAll(): Promise<void> {
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE "partner", "user" RESTART IDENTITY CASCADE`);
}

async function submission(id: string, start: string, end: string, approved: boolean, data: {
  values: { kpiId: string; value: string }[];
  notes?: string;
  photos?: { id: string; consent: boolean }[];
}) {
  await prisma.submission.create({
    data: {
      id,
      projectId: P,
      periodStart: parseDateOnly(start),
      periodEnd: parseDateOnly(end),
      submittedById: ops.id,
      notes: data.notes,
      kpiValues: { create: data.values },
      evidence: {
        create: (data.photos ?? []).map((photo) => ({
          id: photo.id,
          blobKey: `uploads/${photo.id}.png`,
          fileName: `${photo.id}.png`,
          contentType: "image/png",
          sizeBytes: PNG.length,
          consentForReports: photo.consent,
          uploadedById: ops.id,
        })),
      },
      reviews: approved ? { create: { reviewerId: partnership.id, decision: "APPROVED" } } : undefined,
    },
  });
  for (const photo of data.photos ?? []) blobs.set(`uploads/${photo.id}.png`, PNG);
}

/** The text drawn in a PDF made by React PDF (standard fonts write hex strings). */
function pdfText(pdf: Buffer): string {
  let text = "";
  for (const match of pdf.toString("latin1").matchAll(/stream\r?\n([\s\S]*?)endstream/g)) {
    let content: string;
    try {
      content = inflateSync(Buffer.from(match[1] ?? "", "latin1")).toString("latin1");
    } catch {
      continue;
    }
    for (const op of content.matchAll(/\[(.*?)\]\s*TJ/g)) {
      text += [...(op[1] ?? "").matchAll(/<([0-9a-f]+)>/gi)]
        .map((hex) => Buffer.from(hex[1] ?? "", "hex").toString("latin1"))
        .join("");
      text += "\n";
    }
  }
  return text;
}

describe("donor reports (real Postgres)", () => {
  beforeEach(async () => {
    await truncateAll();
    blobs.clear();
    await prisma.user.createMany({
      data: [admin, partnership, ops, outsider].map((u) => ({ ...u, emailVerified: true })),
    });
    await prisma.partner.create({
      data: {
        id: "rp-partner",
        name: "Sahyog Foundation",
        grants: { create: { id: "rp-grant", title: "FY26", totalAmount: "1000000.00", startDate: parseDateOnly("2026-01-01") } },
      },
    });
    await prisma.project.create({
      data: {
        id: P,
        code: "RP-1",
        name: "Reports project",
        startDate: parseDateOnly("2026-01-01"),
        endDate: parseDateOnly("2026-12-31"),
        createdById: admin.id,
        members: { create: [{ userId: ops.id, role: "OPS_MANAGER" }, { userId: partnership.id, role: "PARTNERSHIP_MANAGER" }] },
        funding: { create: { grantId: "rp-grant", amount: "250000.50" } },
        milestones: { create: { title: "Setup", targetDate: parseDateOnly("2026-05-15"), activities: { create: { title: "Install" } } } },
        kpis: {
          create: [
            { id: "rp-cum", name: "Students", unit: "students", type: "OUTCOME", aggregation: "CUMULATIVE" },
            { id: "rp-inc", name: "Sessions", unit: "sessions", type: "ACTIVITY", aggregation: "INCREMENTAL" },
          ],
        },
      },
    });
    await prisma.commitmentVersion.create({
      data: { kpiId: "rp-cum", version: 1, targetValue: "400", deadline: parseDateOnly("2026-12-31"), reason: "x", changedById: admin.id },
    });
    await submission("rp-april", "2026-04-01", "2026-04-30", true, {
      values: [{ kpiId: "rp-cum", value: "100" }, { kpiId: "rp-inc", value: "2.5" }],
      notes: "April note",
    });
    await submission("rp-may", "2026-05-01", "2026-05-31", true, {
      values: [{ kpiId: "rp-cum", value: "150" }, { kpiId: "rp-inc", value: "4" }],
      notes: "May note",
      photos: [{ id: "rp-yes", consent: true }, { id: "rp-no", consent: false }],
    });
    await submission("rp-pending", "2026-05-10", "2026-05-20", false, {
      values: [{ kpiId: "rp-cum", value: "999" }, { kpiId: "rp-inc", value: "50" }],
      notes: "Pending note",
      photos: [{ id: "rp-pending-photo", consent: true }],
    });
  });

  afterAll(async () => {
    await truncateAll();
    await prisma.$disconnect();
  });

  it("uses approved data only and leaves out photos without consent", async () => {
    const { data, photos } = await previewReport(partnership, P, MAY);
    expect(data.kpis.map((k) => [k.name, k.inPeriod, k.toDate, k.percentOfTarget])).toEqual([
      ["Sessions", "4", "6.5", null],
      ["Students", "150", "150", 37.5],
    ]);
    expect(data.notes.map((n) => n.text)).toEqual(["May note"]);
    expect(data.photos.map((p) => p.evidenceId)).toEqual(["rp-yes"]);
    expect(photos[0]?.readUrl).toContain("uploads/rp-yes.png");
    expect(data.funding[0]).toMatchObject({ partner: "Sahyog Foundation", grantTotal: "1000000.00", allocated: "250000.50" });
    expect(data.milestones[0]).toMatchObject({ status: "overdue", activitiesTotal: 1, activitiesCompleted: 0 });
    expect(data.approvedSubmissions).toBe(1);
    expect(data.money).toMatchObject({ received: "0.00", spent: "0.00", balance: "0.00", byCategory: [] });
  });

  it("numbers versions per project and period and audits each one", async () => {
    expect((await generateReport(partnership, P, MAY)).versionNo).toBe(1);
    expect((await generateReport(admin, P, MAY)).versionNo).toBe(2);
    expect((await generateReport(partnership, P, { periodStart: "2026-04-01", periodEnd: "2026-05-31" })).versionNo).toBe(1);
    expect((await listReports(ops, P)).map((r) => r.versionNo)).toEqual([1, 2, 1]);
    expect(await prisma.auditLog.count({ where: { entityType: "report_snapshot", action: "generate" } })).toBe(3);
    expect([...blobs.keys()].filter((key) => key.startsWith(`reports/${P}/`))).toHaveLength(3);
  });

  it("never updates or deletes a snapshot", async () => {
    const { id } = await generateReport(partnership, P, MAY);
    await expect(prisma.reportSnapshot.update({ where: { id }, data: { versionNo: 9 } })).rejects.toThrow(/append-only/);
    await expect(prisma.reportSnapshot.delete({ where: { id } })).rejects.toThrow(/append-only/);
  });

  it("keeps the snapshot even after new approvals", async () => {
    const { id } = await generateReport(partnership, P, MAY);
    await prisma.review.create({ data: { submissionId: "rp-pending", reviewerId: partnership.id, decision: "APPROVED" } });
    expect((await getReport(ops, P, id)).data.notes.map((n) => n.text)).toEqual(["May note"]);
    expect((await previewReport(partnership, P, MAY)).data.notes).toHaveLength(2);
  });

  it("writes the same totals into the PDF and the Excel file as the snapshot JSON", async () => {
    await prisma.fundReceipt.create({
      data: { projectId: P, grantId: "rp-grant", amount: "100000.25", receivedOn: parseDateOnly("2026-05-02"), recordedById: partnership.id },
    });
    await prisma.expenseEntry.create({
      data: { projectId: P, amount: "2500.10", spentOn: parseDateOnly("2026-05-03"), description: "[Training] Fees", recordedById: ops.id },
    });
    const { id } = await generateReport(partnership, P, MAY);
    const data = (await prisma.reportSnapshot.findUniqueOrThrow({ where: { id } })).dataJson as unknown as ReportData;

    const pdf = await downloadReport(ops, P, id, "pdf");
    expect(pdf.body.subarray(0, 4).toString()).toBe("%PDF");
    const text = pdfText(pdf.body);
    for (const kpi of data.kpis) {
      const line = text.split("\n").findIndex((l) => l.startsWith(`${kpi.name} (`));
      expect(line).toBeGreaterThan(-1);
      expect(text.split("\n").slice(line, line + 8)).toEqual(expect.arrayContaining([kpi.toDate, kpi.inPeriod ?? "Not reported"]));
    }
    expect(text).toContain("2,50,000.50");

    const xlsx = await downloadReport(ops, P, id, "xlsx");
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(xlsx.body as unknown as ArrayBuffer);
    const sheet = book.getWorksheet("KPIs");
    const rows = (sheet?.getSheetValues() ?? []).filter(Array.isArray).slice(1) as unknown[][];
    expect(rows.map((row) => [row[1], row[4], row[5]])).toEqual(
      data.kpis.map((kpi) => [`${kpi.name} (${kpi.unit})`, Number(kpi.inPeriod), Number(kpi.toDate)])
    );
    expect(book.getWorksheet("Grant and funding")?.getRow(2).getCell(5).value).toBe(250000.5);
    expect(book.getWorksheet("Photos")?.getRow(2).getCell(1).value).toBe("rp-yes.png");
    const money = book.getWorksheet("Funds received and spent");
    const balance = money?.getSheetValues().find((row) => Array.isArray(row) && row[1] === "Balance (received minus spent)") as unknown[];
    expect(balance?.[3]).toBe(Number(data.money?.balance));
    expect(text).toContain("Balance (received minus spent)");
  });

  it("freezes staff wording with the report, but never lets it change a figure", async () => {
    await submission("rp-may-2", "2026-05-02", "2026-05-30", true, {
      values: [],
      photos: [{ id: "rp-extra", consent: true }],
    });
    const edits = {
      title: "Quarterly update for Sahyog",
      summary: "Enrolment rose after the school camps.",
      closing: "Second batch starts in June.",
      sectionNotes: { kpis: "Sessions doubled.", money: "" },
      hiddenSections: ["milestones" as const],
      kpiComments: { Students: "Ahead of plan.", Ghost: "dropped: no such KPI" },
      photoCaptions: { "rp-yes": "Class 5 lab", "rp-no": "dropped: no consent" },
      hiddenPhotos: ["rp-extra"],
    };
    const { id } = await generateReport(partnership, P, { ...MAY, edits, kpis: [{ name: "Students", toDate: "9999" }] });
    const data = (await getReport(ops, P, id)).data;

    expect(data.kpis.find((k) => k.name === "Students")?.toDate).toBe("150");
    expect(data.photos.map((p) => p.evidenceId)).toEqual(["rp-yes"]);
    expect(data.edits).toEqual({
      title: "Quarterly update for Sahyog",
      summary: "Enrolment rose after the school camps.",
      closing: "Second batch starts in June.",
      sectionNotes: { kpis: "Sessions doubled." },
      hiddenSections: ["milestones"],
      kpiComments: { Students: "Ahead of plan." },
      photoCaptions: { "rp-yes": "Class 5 lab" },
    });

    const text = pdfText((await downloadReport(ops, P, id, "pdf")).body);
    for (const words of ["Quarterly update for Sahyog", "Enrolment rose after the school camps.", "Sessions doubled.", "Students: Ahead of plan.", "Class 5 lab", "Second batch starts in June."]) {
      expect(text).toContain(words);
    }
    expect(text).not.toContain("Milestones (status on");

    const book = new ExcelJS.Workbook();
    await book.xlsx.load((await downloadReport(ops, P, id, "xlsx")).body as unknown as ArrayBuffer);
    expect(book.getWorksheet("Milestones")).toBeUndefined();
    expect(book.getWorksheet("Summary")?.getRow(1).getCell(1).value).toBe("Quarterly update for Sahyog");
    expect(book.getWorksheet("Photos")?.getRow(2).getCell(2).value).toBe("Class 5 lab");
  });

  it("refuses wording that is too long or has unknown fields", async () => {
    await expect(generateReport(partnership, P, { ...MAY, edits: { title: "x".repeat(121) } })).rejects.toThrow();
    await expect(generateReport(partnership, P, { ...MAY, edits: { kpis: [] } })).rejects.toThrow();
    await expect(generateReport(partnership, P, { ...MAY, edits: { hiddenSections: ["everything"] } })).rejects.toThrow();
  });

  it("previews the PDF with the wording without saving, for report staff only", async () => {
    const pdf = await previewReportPdf(partnership, P, { ...MAY, edits: { title: "Draft title" } });
    expect(pdf.body.subarray(0, 4).toString()).toBe("%PDF");
    expect(pdfText(pdf.body)).toContain("Draft title");
    expect(pdfText(pdf.body)).toContain("Preview");
    expect(await prisma.reportSnapshot.count()).toBe(0);
    await expect(previewReportPdf(ops, P, MAY)).rejects.toThrow(AuthorizationError);
    await expect(previewReportPdf(outsider, P, MAY)).rejects.toThrow(AuthorizationError);
  });

  it("lets admin and partnership generate, every member read, and nobody else in", async () => {
    await expect(generateReport(ops, P, MAY)).rejects.toThrow(AuthorizationError);
    await expect(previewReport(ops, P, MAY)).rejects.toThrow(AuthorizationError);
    await expect(listReports(outsider, P)).rejects.toThrow(AuthorizationError);
    const { id } = await generateReport(partnership, P, MAY);
    await expect(getReport(outsider, P, id)).rejects.toThrow(AuthorizationError);
    await expect(downloadReport(ops, P, id, "pdf")).resolves.toBeDefined();
  });
});
