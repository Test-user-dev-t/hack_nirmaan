import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { parseDateOnly, type Role } from "@nirman/shared";
import { prisma } from "@/lib/db";
import { AuthorizationError, type AuthenticatedUser } from "@/lib/permissions";
import { parsePage } from "@/lib/pagination";
import { getProjectsPage } from "@/modules/projects/queries";
import { getDashboardSummary, getKpiProgress } from "../service";

function user(id: string, role: Role): AuthenticatedUser {
  return { id, role, name: id, email: `${id}@nirman.org` };
}
const admin = user("db-admin", "admin");
const ops = user("db-ops", "ops");
const outsider = user("db-out", "ops");
const today = parseDateOnly("2026-12-05");

async function truncateAll(): Promise<void> {
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE "partner", "user" RESTART IDENTITY CASCADE`);
}

let n = 0;
async function submit(projectId: string, values: { kpiId: string; siteId?: string; value: string }[], opts: {
  approved?: boolean; periodEnd?: string; submittedAt?: string; supersedesId?: string; activities?: { activityId: string; state: "COMPLETED" | "IN_PROGRESS" }[];
} = {}) {
  n += 1;
  const id = `db-sub-${n}`;
  await prisma.submission.create({
    data: {
      id,
      projectId,
      periodStart: parseDateOnly("2026-11-01"),
      periodEnd: parseDateOnly(opts.periodEnd ?? "2026-11-30"),
      submittedAt: new Date(opts.submittedAt ?? "2026-12-01T10:00:00Z"),
      submittedById: ops.id,
      supersedesId: opts.supersedesId,
      kpiValues: { create: values },
      activityStates: { create: opts.activities ?? [] },
      reviews: opts.approved === false ? undefined : { create: { reviewerId: admin.id, decision: "APPROVED" } },
    },
  });
  return id;
}

async function project(id: string, members: AuthenticatedUser[]) {
  await prisma.project.create({
    data: {
      id, code: id.toUpperCase(), name: id, startDate: parseDateOnly("2026-01-01"), endDate: parseDateOnly("2027-06-30"),
      createdById: admin.id,
      members: { create: members.map((m) => ({ userId: m.id, role: "OPS_MANAGER" as const })) },
    },
  });
}

describe("dashboard (real Postgres)", () => {
  beforeEach(async () => {
    await truncateAll();
    await prisma.user.createMany({ data: [admin, ops, outsider].map((u) => ({ ...u, emailVerified: true })) });
    await project("db-a", [ops]);
    await project("db-b", [outsider]);
    await prisma.site.createMany({ data: [{ id: "s1", projectId: "db-a", name: "S1" }, { id: "s2", projectId: "db-a", name: "S2" }] });
    await prisma.kpi.createMany({
      data: [
        { id: "cum", projectId: "db-a", name: "Students", unit: "students", type: "OUTCOME", aggregation: "CUMULATIVE" },
        { id: "inc", projectId: "db-a", name: "Sessions", unit: "sessions", type: "ACTIVITY", aggregation: "INCREMENTAL" },
      ],
    });
    await prisma.commitmentVersion.createMany({
      data: [
        { kpiId: "cum", version: 1, targetValue: "500", deadline: parseDateOnly("2027-01-01"), reason: "x", changedById: admin.id },
        { kpiId: "cum", version: 2, targetValue: "400", deadline: parseDateOnly("2027-01-01"), reason: "y", changedById: admin.id },
      ],
    });
    await prisma.milestone.create({
      data: { id: "m1", projectId: "db-a", title: "Setup", targetDate: parseDateOnly("2026-11-15"), activities: { create: { id: "a1", title: "Install" } } },
    });
  });

  afterAll(async () => {
    await truncateAll();
    await prisma.$disconnect();
  });

  it("adds up only approved, uncorrected values: latest per site for cumulative, sum for incremental", async () => {
    await submit("db-a", [{ kpiId: "cum", siteId: "s1", value: "50" }, { kpiId: "inc", siteId: "s1", value: "3" }], { periodEnd: "2026-10-31" });
    const old = await submit("db-a", [{ kpiId: "cum", siteId: "s1", value: "80" }, { kpiId: "cum", siteId: "s2", value: "70" }, { kpiId: "inc", siteId: "s2", value: "4" }]);
    await submit("db-a", [{ kpiId: "cum", siteId: "s1", value: "999" }, { kpiId: "inc", siteId: "s1", value: "100" }], { approved: false, periodEnd: "2026-12-04" });
    const correction = await submit("db-a", [], { approved: false, supersedesId: old });
    await submit("db-a", [{ kpiId: "cum", siteId: "s1", value: "90" }, { kpiId: "cum", siteId: "s2", value: "70" }, { kpiId: "inc", siteId: "s2", value: "5" }], { supersedesId: correction });

    const kpis = await getKpiProgress(ops, "db-a", today);
    expect(kpis.find((k) => k.kpiId === "cum")).toMatchObject({ achieved: "160", target: "400", percentOfTarget: 40 });
    expect(kpis.find((k) => k.kpiId === "inc")).toMatchObject({ achieved: "8", target: null, percentOfTarget: null });

    const summary = await getDashboardSummary(ops, today);
    expect(summary.projects.find((p) => p.id === "db-a")?.kpis).toEqual(kpis);
  });

  it("marks a milestone done only when all its activities are approved as completed", async () => {
    await submit("db-a", [], { activities: [{ activityId: "a1", state: "COMPLETED" }] });
    const summary = await getDashboardSummary(ops, today);
    expect(summary.projects[0]?.status).toBe("on_track");
    expect(summary.counts).toMatchObject({ projects: 1, overdueMilestones: 0, staleProjects: 0 });
  });

  it("reports overdue, stale and behind plan, most severe first", async () => {
    await prisma.plannedValue.create({ data: { kpiId: "cum", periodStart: parseDateOnly("2026-12-01"), plannedValue: "300" } });
    await prisma.milestone.create({ data: { projectId: "db-a", title: "Training", targetDate: parseDateOnly("2026-12-20") } });
    await submit("db-b", [], { submittedAt: "2026-11-01T10:00:00Z" });

    const summary = await getDashboardSummary(admin, today);
    expect(summary.counts).toEqual({ projects: 2, milestonesDueNext30Days: 1, overdueMilestones: 1, staleProjects: 2 });
    expect(summary.needsAttention.map((p) => [p.code, p.status])).toEqual([["DB-A", "overdue"], ["DB-B", "stale"]]);
    expect(summary.needsAttention[0]?.reasons).toContain("Students: 0 approved, 300 planned by now");
  });

  it("only shows a user their own projects", async () => {
    expect((await getDashboardSummary(ops, today)).projects.map((p) => p.id)).toEqual(["db-a"]);
    expect((await getDashboardSummary(outsider, today)).projects.map((p) => p.id)).toEqual(["db-b"]);
    await expect(getKpiProgress(outsider, "db-a", today)).rejects.toThrow(AuthorizationError);
    await expect(getDashboardSummary(null, today)).rejects.toThrow(AuthorizationError);
  });

  it("uses the same health for programme groups, filtered pages and facets", async () => {
    const education = { id: "education", name: "Education" };
    const health = { id: "health", name: "Community Health" };
    await prisma.programTemplate.createMany({ data: [education, health] });
    await project("db-c", [ops]);
    await project("db-d", [ops]);
    await prisma.project.updateMany({
      where: { id: { in: ["db-a", "db-c"] } },
      data: { programTemplateId: education.id, name: "School" },
    });
    await prisma.project.update({
      where: { id: "db-b" },
      data: { programTemplateId: health.id, code: "DB-0", name: "School health" },
    });
    const kpi = await prisma.kpi.create({
      data: {
        projectId: "db-c", name: "Visits", unit: "visits", type: "OUTPUT", aggregation: "INCREMENTAL",
        planned: { create: { periodStart: today, plannedValue: "2" } },
      },
    });
    // An unapproved update keeps the project fresh, but its values do not count against plan.
    await submit("db-c", [{ kpiId: kpi.id, value: "20" }], { approved: false });
    await submit("db-d", []);

    const summary = await getDashboardSummary(admin, today);
    expect(summary.projects.map(({ code, programme, status }) => [code, programme, status])).toEqual([
      ["DB-0", health, "stale"], ["DB-A", education, "overdue"],
      ["DB-C", education, "behind_plan"], ["DB-D", null, "on_track"],
    ]);
    expect(summary.programmeHealth).toEqual([
      { programme: health, healthCounts: { overdue: 0, stale: 1, behind_plan: 0, on_track: 0 } },
      { programme: education, healthCounts: { overdue: 1, stale: 0, behind_plan: 1, on_track: 0 } },
      { programme: null, healthCounts: { overdue: 0, stale: 0, behind_plan: 0, on_track: 1 } },
    ]);

    const healthPage = await getProjectsPage(admin, parsePage({}), { sort: "health" }, today);
    expect(healthPage.projects.map((row) => row.health)).toEqual(["overdue", "stale", "behind_plan", "on_track"]);
    const namePage = await getProjectsPage(ops, parsePage({}), { sort: "name" }, today);
    expect(namePage.projects.map((row) => row.code)).toEqual(["DB-D", "DB-A", "DB-C"]);

    const filters = { programId: education.id, sort: "name" } as const;
    const paging = { q: "sChOoL", limit: 1 };
    const first = await getProjectsPage(ops, parsePage(paging), filters, today);
    const expectedCounts = { overdue: 1, stale: 0, behind_plan: 1, on_track: 0 };
    expect(first).toMatchObject({
      projects: [{ code: "DB-A", programme: education, health: "overdue" }],
      programmes: [education],
      healthCounts: expectedCounts,
      page: { total: 2, nextCursor: expect.any(String) },
    });
    const next = await getProjectsPage(ops, parsePage({ ...paging, cursor: first.page.nextCursor }), filters, today);
    expect(next).toMatchObject({
      projects: [{ code: "DB-C", programme: education, health: "behind_plan" }],
      healthCounts: expectedCounts,
      page: { total: 2, nextCursor: null },
    });
    const filtered = await getProjectsPage(ops, parsePage(paging), { ...filters, health: "behind_plan" }, today);
    expect(filtered).toMatchObject({
      projects: [{ code: "DB-C" }],
      healthCounts: expectedCounts,
      page: { total: 1, nextCursor: null },
    });

    const hidden = await getProjectsPage(outsider, parsePage(paging), filters, today);
    expect(hidden).toMatchObject({
      projects: [],
      programmes: [health],
      healthCounts: { overdue: 0, stale: 0, behind_plan: 0, on_track: 0 },
      page: { total: 0, nextCursor: null },
    });
    expect((await getDashboardSummary(outsider, today)).programmeHealth.map((group) => group.programme)).toEqual([health]);
  });
});
