import { hashPassword } from "better-auth/crypto";
import ExcelJS from "exceljs";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parseDateOnly } from "@nirman/shared";
import { createApp } from "@/app";
import { prisma } from "@/lib/db";
import { getUtilisationCertificate } from "../utilisation-certificate";

const app = createApp();
const origin = process.env.BETTER_AUTH_URL || "http://localhost:3000";
const password = "CertificateTest123!";
const params = { grantId: "uc-grant" };
const query = { fy: "2025-26", format: "xlsx" };
const path = `/api/grants/${params.grantId}/utilisation-certificate`;
const admin = { id: "uc-admin", role: "admin", email: "uc-admin@nirman.org", name: "Admin" } as const;
const truncate = () => prisma.$executeRawUnsafe('TRUNCATE TABLE "partner", "user" RESTART IDENTITY CASCADE');

async function cookieFor(id: string): Promise<string> {
  const response = await request(app).post("/api/auth/sign-in/email").set("Origin", origin)
    .send({ email: `${id}@nirman.org`, password });
  expect(response.status).toBe(200);
  return (response.headers["set-cookie"] as unknown as string[]).map((cookie) => cookie.split(";")[0]).join("; ");
}

describe("utilisation certificate (real Postgres)", () => {
  beforeAll(async () => {
    await truncate();
    const encodedPassword = await hashPassword(password);
    for (const user of [
      admin, { id: "uc-member", role: "partnership" }, { id: "uc-partial", role: "partnership" },
      { id: "uc-outsider", role: "partnership" }, { id: "uc-ops", role: "ops" }, { id: "uc-field", role: "field" },
    ]) {
      await prisma.user.create({
        data: {
          name: user.id, email: `${user.id}@nirman.org`, emailVerified: true, ...user,
          accounts: { create: { id: `${user.id}-account`, accountId: user.id, providerId: "credential", password: encodedPassword } },
        },
      });
    }
    await prisma.partner.create({
      data: {
        name: "Certificate funder",
        grants: { create: ["uc-grant", "uc-other-grant"].map((id) => ({
          id, title: id, totalAmount: "10000", startDate: parseDateOnly("2024-04-01"),
        })) },
      },
    });
    for (const id of ["uc-sole", "uc-shared"]) {
      await prisma.project.create({
        data: {
          id, name: id, code: id, startDate: parseDateOnly("2024-04-01"), endDate: parseDateOnly("2027-03-31"),
          createdById: admin.id,
          funding: { create: [
            { grantId: params.grantId, amount: "5000" },
            ...(id === "uc-shared" ? [{ grantId: "uc-other-grant", amount: "4000" }] : []),
          ] },
          members: { create: [
            { userId: "uc-member", role: "PARTNERSHIP_MANAGER" },
            { userId: "uc-ops", role: "OPS_MANAGER" },
            ...(id === "uc-sole" ? [{ userId: "uc-partial", role: "PARTNERSHIP_MANAGER" as const }] : []),
          ] },
        },
      });
    }
    await prisma.fundReceipt.createMany({
      data: [
        { on: "2025-03-31", amount: "200.00" }, { on: "2025-04-01", amount: "300.10" },
        { on: "2026-03-31", amount: "80.20" }, { on: "2026-03-31", amount: "-80.20" },
        { on: "2026-03-31", amount: "100.20", projectId: "uc-shared" }, { on: "2026-04-01", amount: "999.00" },
        { on: "2026-03-31", amount: "77.00", projectId: "uc-shared", grantId: "uc-other-grant" },
      ].map(({ on, ...row }) => ({
        projectId: "uc-sole", grantId: params.grantId, receivedOn: parseDateOnly(on), recordedById: admin.id, ...row,
      })),
    });
    await prisma.submission.create({
      data: {
        id: "uc-pending", projectId: "uc-sole", submittedById: "uc-field",
        periodStart: parseDateOnly("2026-03-01"), periodEnd: parseDateOnly("2026-03-31"),
      },
    });
    await prisma.submission.create({
      data: {
        id: "uc-approved", projectId: "uc-sole", submittedById: "uc-field",
        periodStart: parseDateOnly("2026-03-01"), periodEnd: parseDateOnly("2026-03-31"),
        reviews: { create: { reviewerId: admin.id, decision: "APPROVED" } },
      },
    });
    for (const { on, decision = "VERIFIED", ...row } of [
      { id: "uc-old", on: "2025-03-31", amount: "150.00" },
      { id: "uc-materials", on: "2025-04-01", amount: "0.10" },
      { id: "uc-replaced", on: "2026-03-31", amount: "123.40" },
      { id: "uc-replacement", on: "2026-03-31", amount: "0.20", supersedesId: "uc-replaced" },
      { id: "uc-unchecked", on: "2026-03-31", amount: "24.00", decision: null },
      { id: "uc-queried", on: "2026-03-31", amount: "50.00", decision: "QUERIED" as const },
      { id: "uc-later", on: "2026-04-01", amount: "140.00" },
      { id: "uc-field-pending", on: "2026-03-31", amount: "99.00", submissionId: "uc-pending" },
      { id: "uc-field-approved", on: "2026-03-31", amount: "10.50", submissionId: "uc-approved", description: "Legacy entry" },
      { id: "uc-co-funded", on: "2026-03-31", amount: "88.00", projectId: "uc-shared" },
    ] as const) {
      await prisma.expenseEntry.create({
        data: {
          projectId: "uc-sole", description: "[Materials] Supplies", spentOn: parseDateOnly(on), recordedById: "uc-ops",
          ...row, checks: decision ? { create: { checkerId: admin.id, decision } } : undefined,
        },
      });
    }
  });

  afterAll(async () => {
    await truncate();
    await prisma.$disconnect();
  });

  it("nets receipts and reports only current approved and attributable spending in the FY", async () => {
    await expect(getUtilisationCertificate(admin, params, query)).resolves.toMatchObject({
      received: "400.30", spent: "10.80", balance: "389.50", hasUnattributedSpending: true,
      categories: [{ category: "Materials", amount: "0.30" }, { category: "Other", amount: "10.50" }],
    });
  });

  it("downloads Excel as a partnership member and PDF as admin", async () => {
    const excel = await request(app).get(path).query(query).set("Cookie", await cookieFor("uc-member")).responseType("blob");
    expect(excel.status).toBe(200);
    expect(excel.headers["content-disposition"]).toContain("utilisation-certificate-2025-26.xlsx");
    expect(excel.headers["cache-control"]).toBe("private, no-store");
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(Uint8Array.from(excel.body).buffer);
    expect(workbook.getWorksheet("Totals")?.getCell("B4").value).toBe(389.5);
    expect(workbook.getWorksheet("Spending by category")?.getCell("B2").value).toBe(0.3);
    expect(workbook.getWorksheet("Certificate")?.getCell("B5").value).toContain("no grant assignment");

    const pdf = await request(app).get(path).query({ ...query, format: "pdf" }).set("Cookie", await cookieFor(admin.id)).responseType("blob");
    expect(pdf.status).toBe(200);
    expect(pdf.headers["content-type"]).toBe("application/pdf");
    expect(pdf.body.subarray(0, 5).toString()).toBe("%PDF-");
  });

  it("rejects missing sessions or access before validating the query", async () => {
    const invalid = { fy: "2025-27", format: "csv" };
    const anonymous = await request(app).get(path).query(invalid);
    expect(anonymous.status).toBe(401);
    for (const user of ["uc-outsider", "uc-partial", "uc-ops"]) {
      const response = await request(app).get(path).query(invalid).set("Cookie", await cookieFor(user));
      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe("forbidden");
    }
    const member = await request(app).get(path).query(invalid).set("Cookie", await cookieFor("uc-member"));
    expect(member.status).toBe(400);
    expect(member.body.error.fieldErrors).toMatchObject({ fy: expect.any(String), format: expect.any(String) });
  });
});
