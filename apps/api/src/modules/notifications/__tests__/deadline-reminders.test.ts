import { parseDateOnly } from "@nirman/shared";
import { afterAll, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { runReminders } from "../reminders";

const day = parseDateOnly("2026-12-10");
const quiet = () => undefined;
const truncate = () => prisma.$executeRawUnsafe('TRUNCATE TABLE "partner", "user" RESTART IDENTITY CASCADE');

afterAll(async () => {
  await truncate();
  await prisma.$disconnect();
});

it("generates due and overdue inbox events once per obligation, recipient and day", async () => {
  await truncate();
  await prisma.user.createMany({
    data: [
      { id: "dl-admin", role: "admin" }, { id: "dl-member", role: "partnership" },
      { id: "dl-other", role: "partnership" }, { id: "dl-viewer", role: "partnership" },
      { id: "dl-disabled", role: "partnership", disabledAt: day }, { id: "dl-ops", role: "ops" },
    ].map((user) => ({ ...user, name: user.id, email: `${user.id}@nirman.org` })),
  });
  await prisma.partner.create({
    data: {
      name: "Deadline funder",
      grants: { create: { id: "dl-grant", title: "Grant", totalAmount: "1000", startDate: day } },
    },
  });
  for (const id of ["dl-a", "dl-b"]) {
    await prisma.project.create({
      data: {
        id, name: id, code: id, status: "ACTIVE", startDate: day, endDate: parseDateOnly("2027-03-31"),
        createdById: "dl-admin",
        funding: { create: { grantId: "dl-grant", amount: "500" } },
        members: { create: [
          { userId: "dl-member", role: "PARTNERSHIP_MANAGER" },
          { userId: "dl-viewer", role: "VIEWER" },
          { userId: "dl-disabled", role: "PARTNERSHIP_MANAGER" },
          { userId: "dl-ops", role: "OPS_MANAGER" },
        ] },
      },
    });
  }
  const kind = await prisma.reportKind.findFirstOrThrow();
  const periodStart = parseDateOnly("2026-11-01");
  const periodEnd = parseDateOnly("2026-11-30");
  await prisma.reportDue.createMany({
    data: [
      { id: "dl-7", on: "2026-12-17" }, { id: "dl-2", on: "2026-12-12" },
      { id: "dl-over", on: "2026-12-09" }, { id: "dl-today", on: "2026-12-10" },
      { id: "dl-3", on: "2026-12-13" }, { id: "dl-cancelled", on: "2026-12-09", cancelledAt: day },
      { id: "dl-met", on: "2026-12-09", periodEnd: parseDateOnly("2026-11-10") },
    ].map(({ on, ...due }) => ({
      projectId: "dl-a", kindId: kind.id, dueOn: parseDateOnly(on), periodStart, periodEnd, createdById: "dl-admin", ...due,
    })),
  });
  await prisma.reportSnapshot.create({
    data: {
      projectId: "dl-a", periodStart, periodEnd: parseDateOnly("2026-11-10"),
      dataJson: {}, versionNo: 1, templateVersion: "2", pdfBlobKey: "test",
      generatedById: "dl-admin", issue: { create: { issuedById: "dl-admin" } },
    },
  });
  await prisma.grantInstalment.createMany({
    data: [
      { id: "dl-partly-paid", dueOn: parseDateOnly("2026-12-09") },
      { id: "dl-paid", dueOn: parseDateOnly("2026-12-09") },
      { id: "dl-instalment-cancelled", dueOn: parseDateOnly("2026-12-09"), cancelledAt: day },
      { id: "dl-instalment-today", dueOn: day },
    ].map((row) => ({ ...row, label: row.id, grantId: "dl-grant", amount: "100", createdById: "dl-admin" })),
  });
  await prisma.fundReceipt.createMany({
    data: [
      { instalmentId: "dl-partly-paid", amount: "100" },
      { instalmentId: "dl-partly-paid", amount: "-100" },
      { instalmentId: "dl-partly-paid", amount: "50" },
      { instalmentId: "dl-paid", amount: "100" },
    ].map((row) => ({ ...row, projectId: "dl-a", grantId: "dl-grant", receivedOn: day, recordedById: "dl-admin" })),
  });

  await Promise.all([runReminders(day, quiet), runReminders(day, quiet)]);
  const notifications = await prisma.notification.findMany({ orderBy: { dedupeKey: "asc" } });
  expect(notifications.map(({ dedupeKey, kind, title, userId }) => [dedupeKey, kind, title, userId])).toEqual([
    ["grant-instalment-overdue:dl-partly-paid:2026-12-10", "grant_instalment_overdue", "A grant instalment is overdue", "dl-member"],
    ["report-deadline:dl-2:2026-12-10", "report_due_soon", "A report is due in 2 days", "dl-member"],
    ["report-deadline:dl-7:2026-12-10", "report_due_soon", "A report is due in 7 days", "dl-member"],
    ["report-deadline:dl-over:2026-12-10", "report_overdue", "A report is overdue", "dl-member"],
  ]);
  expect(await prisma.auditLog.count({ where: { entityType: "notification" } })).toBe(4);

  await runReminders(parseDateOnly("2026-12-11"), quiet);
  expect(await prisma.notification.count({ where: { dedupeKey: "report-deadline:dl-over:2026-12-11" } })).toBe(1);
  expect(await prisma.notification.count({ where: { dedupeKey: "grant-instalment-overdue:dl-partly-paid:2026-12-11" } })).toBe(1);
});
