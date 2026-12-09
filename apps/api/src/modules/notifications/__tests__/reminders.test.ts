import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { parseDateOnly } from "@nirman/shared";
import { prisma } from "@/lib/db";
import { buildDigests, findProjectAlerts, formatDigest, runReminders } from "../reminders";

const today = parseDateOnly("2026-12-05");
const quiet = () => undefined;

async function truncateAll(): Promise<void> {
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE "partner", "user" RESTART IDENTITY CASCADE`);
}

async function project(id: string, opts: { status?: "ACTIVE" | "DRAFT" | "ON_HOLD"; members: string[]; milestone?: string; done?: boolean; lastUpdate?: string }) {
  await prisma.project.create({
    data: {
      id, code: id.toUpperCase(), name: id, status: opts.status ?? "ACTIVE",
      startDate: parseDateOnly("2026-01-01"), endDate: parseDateOnly("2027-12-31"), createdById: "rm-admin",
      members: { create: opts.members.map((userId) => ({ userId, role: "OPS_MANAGER" as const })) },
      milestones: opts.milestone
        ? { create: { id: `${id}-ms`, title: "Setup", targetDate: parseDateOnly(opts.milestone), activities: { create: { id: `${id}-act`, title: "Install" } } } }
        : undefined,
    },
  });
  if (opts.lastUpdate) {
    await prisma.submission.create({
      data: {
        projectId: id, periodStart: parseDateOnly("2026-10-01"), periodEnd: parseDateOnly("2026-10-31"), submittedById: "rm-ops",
        submittedAt: new Date(`${opts.lastUpdate}T09:00:00Z`),
        activityStates: opts.done ? { create: { activityId: `${id}-act`, state: "COMPLETED" } } : undefined,
        reviews: opts.done ? { create: { reviewerId: "rm-admin", decision: "APPROVED" } } : undefined,
      },
    });
  }
}

describe("reminders job (real Postgres)", () => {
  beforeEach(async () => {
    await truncateAll();
    await prisma.user.createMany({
      data: [
        { id: "rm-admin", name: "Admin", email: "rm-admin@nirman.org", role: "admin", emailVerified: true },
        { id: "rm-ops", name: "Ops", email: "rm-ops@nirman.org", role: "ops", emailVerified: true },
        { id: "rm-part", name: "Part", email: "rm-part@nirman.org", role: "partnership", emailVerified: true },
        { id: "rm-quiet", name: "Quiet", email: "rm-quiet@nirman.org", role: "ops", emailVerified: true },
      ],
    });
    await project("rm-overdue", { members: ["rm-ops"], milestone: "2026-12-01", lastUpdate: "2026-12-03" });
    await project("rm-stale", { members: ["rm-part"], lastUpdate: "2026-11-21" });
    await project("rm-fine", { members: ["rm-quiet"], milestone: "2026-11-01", done: true, lastUpdate: "2026-11-22" });
    await project("rm-draft", { status: "DRAFT", members: ["rm-quiet"], milestone: "2026-01-02" });
    await project("rm-hold", { status: "ON_HOLD", members: ["rm-quiet"] });
  });

  afterAll(async () => {
    await truncateAll();
    await prisma.$disconnect();
  });

  it("picks exactly the active projects that are overdue or stale", async () => {
    const alerts = await findProjectAlerts(today);
    expect(alerts).toEqual([
      { projectId: "rm-overdue", code: "RM-OVERDUE", name: "rm-overdue", overdueMilestones: [{ title: "Setup", targetDate: "2026-12-01" }], staleDays: null, checksWaiting: 0 },
      { projectId: "rm-stale", code: "RM-STALE", name: "rm-stale", overdueMilestones: [], staleDays: 14, checksWaiting: 0 },
    ]);
  });

  it("sends each user their own projects, and admins everything", async () => {
    const digests = await buildDigests(today, await findProjectAlerts(today));
    expect(digests.map((d) => [d.userId, d.alerts.map((a) => a.projectId)])).toEqual([
      ["rm-admin", ["rm-overdue", "rm-stale"]],
      ["rm-ops", ["rm-overdue"]],
      ["rm-part", ["rm-stale"]],
    ]);
    expect(formatDigest(digests[2]!)).toContain("No progress update for 14 days");
  });

  it("leaves out field agents, funders, disabled accounts and view-only members", async () => {
    await prisma.user.createMany({
      data: [
        { id: "rm-field", name: "Field", email: "rm-field@nirman.org", role: "field", emailVerified: true },
        { id: "rm-donor", name: "Donor", email: "rm-donor@example.org", role: "donor", emailVerified: true },
        { id: "rm-off", name: "Off", email: "rm-off@nirman.org", role: "ops", emailVerified: true, disabledAt: new Date() },
        { id: "rm-view", name: "View", email: "rm-view@nirman.org", role: "ops", emailVerified: true },
      ],
    });
    await prisma.site.create({ data: { id: "rm-site", projectId: "rm-overdue", name: "Site" } });
    await prisma.projectMember.createMany({
      data: [
        { projectId: "rm-overdue", userId: "rm-field", role: "FIELD", siteId: "rm-site" },
        { projectId: "rm-overdue", userId: "rm-off", role: "OPS_MANAGER" },
        { projectId: "rm-overdue", userId: "rm-view", role: "VIEWER" },
      ],
    });
    const ids = (await buildDigests(today, await findProjectAlerts(today))).map((d) => d.userId);
    expect(ids).toEqual(["rm-admin", "rm-ops", "rm-part"]);
  });

  it("does nothing the second time on the same day, and runs again the next day", async () => {
    const first = await runReminders(today, quiet);
    const second = await runReminders(today, quiet);
    expect(first).toMatchObject({ written: 3, alreadyDone: 0, alerts: 2 });
    expect(second).toMatchObject({ written: 0, alreadyDone: 3 });
    expect(await prisma.auditLog.count({ where: { entityType: "reminder_digest" } })).toBe(3);

    const both = await Promise.all([runReminders(parseDateOnly("2026-12-06"), quiet), runReminders(parseDateOnly("2026-12-06"), quiet)]);
    // On the 6th, rm-fine has also gone 14 days without an update, so its member is told too.
    expect(both.map((r) => r.written).sort()).toEqual([0, 4]);
    const row = await prisma.auditLog.findFirstOrThrow({ where: { entityId: "rm-ops:2026-12-05" } });
    expect(row.afterJson).toMatchObject({ sent: true, alerts: [{ code: "RM-OVERDUE" }] });
  });
});
