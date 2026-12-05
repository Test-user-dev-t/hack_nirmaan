import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";

async function truncateAll(): Promise<void> {
  await prisma.$executeRawUnsafe(`
    TRUNCATE TABLE
      "audit_log",
      "report_snapshot",
      "expense_entry",
      "fund_receipt",
      "comment",
      "review",
      "evidence",
      "submission_activity_status",
      "submission_kpi_value",
      "submission",
      "planned_value",
      "commitment_acknowledgement",
      "commitment_version",
      "kpi",
      "activity",
      "milestone",
      "site",
      "project_member",
      "project_funding",
      "project",
      "kpi_template",
      "program_template",
      "donor_grant",
      "partner",
      "uploaded_photo",
      "verification",
      "account",
      "session",
      "user"
    RESTART IDENTITY CASCADE
  `);
}

interface Fixtures {
  adminId: string;
  opsId: string;
  partnershipId: string;
  projectId: string;
  milestoneId: string;
  activityId: string;
  siteId: string;
  kpiId: string;
  submissionId: string;
}

async function seedFixtures(): Promise<Fixtures> {
  await prisma.user.createMany({
    data: [
      {
        id: "ds-admin",
        name: "Admin",
        email: "ds-admin@nirman.org",
        role: "admin",
        emailVerified: true,
      },
      {
        id: "ds-ops",
        name: "Ops",
        email: "ds-ops@nirman.org",
        role: "ops",
        emailVerified: true,
      },
      {
        id: "ds-part",
        name: "Partnership",
        email: "ds-part@nirman.org",
        role: "partnership",
        emailVerified: true,
      },
    ],
  });

  const project = await prisma.project.create({
    data: {
      id: "ds-proj-1",
      code: "DS-001",
      name: "Domain Schema Test Project",
      status: "ACTIVE",
      startDate: new Date("2026-01-01"),
      endDate: new Date("2026-12-31"),
      createdById: "ds-admin",
    },
  });

  const milestone = await prisma.milestone.create({
    data: {
      id: "ds-ms-1",
      projectId: project.id,
      title: "Milestone 1",
      targetDate: new Date("2026-06-30"),
      sortOrder: 1,
    },
  });

  const site = await prisma.site.create({
    data: {
      id: "ds-site-1",
      projectId: project.id,
      name: "Centre A",
    },
  });

  const activity = await prisma.activity.create({
    data: {
      id: "ds-act-1",
      milestoneId: milestone.id,
      title: "Activity 1",
      ownerId: "ds-ops",
      siteId: site.id,
      sortOrder: 1,
    },
  });

  const kpi = await prisma.kpi.create({
    data: {
      id: "ds-kpi-1",
      projectId: project.id,
      milestoneId: milestone.id,
      name: "Students Enrolled",
      unit: "students",
      type: "OUTCOME",
      aggregation: "CUMULATIVE",
    },
  });

  const submission = await prisma.submission.create({
    data: {
      id: "ds-sub-1",
      projectId: project.id,
      periodStart: new Date("2026-04-01"),
      periodEnd: new Date("2026-04-30"),
      submittedById: "ds-ops",
      notes: "April update",
    },
  });

  return {
    adminId: "ds-admin",
    opsId: "ds-ops",
    partnershipId: "ds-part",
    projectId: project.id,
    milestoneId: milestone.id,
    activityId: activity.id,
    siteId: site.id,
    kpiId: kpi.id,
    submissionId: submission.id,
  };
}

describe("domain schema constraints and append-only triggers (real Postgres)", () => {
  let fx: Fixtures;

  beforeEach(async () => {
    await truncateAll();
    fx = await seedFixtures();
  });

  afterAll(async () => {
    await truncateAll();
    await prisma.$disconnect();
  });

  it("enforces comment_single_target CHECK constraint (at most one target)", async () => {
    // 0 targets (project-level comment) succeeds
    await expect(
      prisma.comment.create({
        data: {
          projectId: fx.projectId,
          authorId: fx.opsId,
          body: "Project-level note",
        },
      })
    ).resolves.toBeDefined();

    // 1 target (milestone) succeeds
    await expect(
      prisma.comment.create({
        data: {
          projectId: fx.projectId,
          milestoneId: fx.milestoneId,
          authorId: fx.opsId,
          body: "Milestone note",
        },
      })
    ).resolves.toBeDefined();

    // 2 targets (milestone + activity) rejected
    await expect(
      prisma.comment.create({
        data: {
          projectId: fx.projectId,
          milestoneId: fx.milestoneId,
          activityId: fx.activityId,
          authorId: fx.opsId,
          body: "Invalid dual target",
        },
      })
    ).rejects.toThrow(/comment_single_target/);

    // 3 targets rejected
    await expect(
      prisma.comment.create({
        data: {
          projectId: fx.projectId,
          milestoneId: fx.milestoneId,
          activityId: fx.activityId,
          submissionId: fx.submissionId,
          authorId: fx.opsId,
          body: "Invalid triple target",
        },
      })
    ).rejects.toThrow(/comment_single_target/);
  });

  it("enforces partial unique indexes for project-wide (NULL siteId) and per-site KPI values", async () => {
    // First project-wide (siteId: null) KPI value succeeds
    await expect(
      prisma.submissionKpiValue.create({
        data: {
          submissionId: fx.submissionId,
          kpiId: fx.kpiId,
          siteId: null,
          value: "120.0000",
        },
      })
    ).resolves.toBeDefined();

    // Second project-wide (siteId: null) KPI value for same (submissionId, kpiId) is rejected
    await expect(
      prisma.submissionKpiValue.create({
        data: {
          submissionId: fx.submissionId,
          kpiId: fx.kpiId,
          siteId: null,
          value: "130.0000",
        },
      })
    ).rejects.toThrow(/submission_kpi_value_project_wide_uniq|Unique constraint/);

    // Site-specific value for same (submissionId, kpiId) succeeds
    await expect(
      prisma.submissionKpiValue.create({
        data: {
          submissionId: fx.submissionId,
          kpiId: fx.kpiId,
          siteId: fx.siteId,
          value: "50.0000",
        },
      })
    ).resolves.toBeDefined();

    // Duplicate site-specific value is rejected
    await expect(
      prisma.submissionKpiValue.create({
        data: {
          submissionId: fx.submissionId,
          kpiId: fx.kpiId,
          siteId: fx.siteId,
          value: "55.0000",
        },
      })
    ).rejects.toThrow(/submission_kpi_value_site_uniq|Unique constraint/);
  });

  it("blocks UPDATE and DELETE on append-only submission and review tables", async () => {
    const review = await prisma.review.create({
      data: {
        submissionId: fx.submissionId,
        reviewerId: fx.partnershipId,
        decision: "APPROVED",
        comment: "Looks good",
      },
    });

    await expect(
      prisma.submission.update({
        where: { id: fx.submissionId },
        data: { notes: "Tampered note" },
      })
    ).rejects.toThrow(/append-only/);

    await expect(
      prisma.submission.delete({
        where: { id: fx.submissionId },
      })
    ).rejects.toThrow(/append-only/);

    await expect(
      prisma.review.update({
        where: { id: review.id },
        data: { decision: "CHANGES_REQUESTED" },
      })
    ).rejects.toThrow(/append-only/);

    await expect(
      prisma.review.delete({
        where: { id: review.id },
      })
    ).rejects.toThrow(/append-only/);
  });
});
