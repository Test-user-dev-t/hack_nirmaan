/**
 * Demo progress for the dashboard and reports. Run after `npm run db:seed`.
 * Insert-only: rows are created once, keyed by fixed ids, and never updated.
 * Dates are relative to today, so the demo looks the same whenever it is seeded.
 *
 * - NIR-2026-01 (seed project): an approved update last month, and an overdue milestone.
 * - NIR-2026-04 Skilling centre: on track.
 * - NIR-2026-05 Health camps: stale (last update 30 days ago). Ops is NOT a member.
 */
import { PrismaClient, type Prisma } from "@prisma/client";
import { assertSeedAllowed } from "../src/modules/auth/seed-guard";

const prisma = new PrismaClient();
const DAY = 24 * 60 * 60 * 1000;

function dateOnly(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}
const today = dateOnly(new Date());
const daysFrom = (n: number) => new Date(today.getTime() + n * DAY);
const monthStart = (offset: number) => new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + offset, 1));
const lastMonthStart = monthStart(-1);
const lastMonthEnd = new Date(monthStart(0).getTime() - DAY);

async function userId(email: string): Promise<string> {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) throw new Error(`Run npm run db:seed first: ${email} is missing.`);
  return user.id;
}

/** Create the row only if a row with this id does not exist. */
async function once(exists: Promise<unknown>, create: () => Promise<unknown>): Promise<void> {
  if (!(await exists)) await create();
}

async function approvedSubmission(data: Prisma.SubmissionUncheckedCreateInput, reviewerId: string) {
  await once(prisma.submission.findUnique({ where: { id: data.id } }), () =>
    prisma.submission.create({
      data: { ...data, reviews: { create: { reviewerId, decision: "APPROVED", comment: "Checked against attendance registers." } } },
    })
  );
}

async function demoProject(params: {
  id: string;
  code: string;
  name: string;
  description: string;
  adminId: string;
  members: { userId: string; role: "PARTNERSHIP_MANAGER" | "OPS_MANAGER" }[];
  kpi: { id: string; name: string; unit: string; target: string };
  milestone: { id: string; title: string; inDays: number };
}) {
  const taken = await prisma.project.findUnique({ where: { code: params.code } });
  if (taken && taken.id !== params.id) throw new Error(`Project code ${params.code} is already used by another project.`);
  await once(prisma.project.findUnique({ where: { id: params.id } }), () =>
    prisma.project.create({
      data: {
        id: params.id,
        code: params.code,
        name: params.name,
        description: params.description,
        status: "ACTIVE",
        startDate: monthStart(-6),
        endDate: monthStart(9),
        createdById: params.adminId,
        funding: { create: { grantId: COMMUNITY_GRANT_ID, amount: "500000.00" } },
        members: { create: params.members },
        milestones: { create: { id: params.milestone.id, title: params.milestone.title, targetDate: daysFrom(params.milestone.inDays), sortOrder: 1 } },
        kpis: {
          create: {
            id: params.kpi.id,
            name: params.kpi.name,
            unit: params.kpi.unit,
            type: "OUTCOME",
            aggregation: "CUMULATIVE",
            commitments: {
              create: { version: 1, targetValue: params.kpi.target, deadline: monthStart(9), reason: "Initial donor agreement", changedById: params.adminId },
            },
          },
        },
      },
    })
  );
}

const COMMUNITY_GRANT_ID = "demo-grant-community-fy26";

/** A second grant for the two extra projects, so no grant is allocated beyond its total. */
async function communityGrant(): Promise<void> {
  const digital = await prisma.donorGrant.findUniqueOrThrow({ where: { id: "seed-grant-digital-fy26" } });
  const data = {
    partnerId: digital.partnerId,
    title: "Community Programmes Grant FY26",
    agreementRef: "SAH-CSR-2026-02",
    totalAmount: "1000000.00",
    currency: "INR",
    startDate: new Date("2026-04-01"),
    endDate: new Date("2027-03-31"),
  };
  await prisma.donorGrant.upsert({ where: { id: COMMUNITY_GRANT_ID }, update: data, create: { id: COMMUNITY_GRANT_ID, ...data } });
}

/**
 * Older demo databases linked the two extra projects to the digital grant, beyond its total.
 * Move those links to the community grant so a re-run fixes them (project_funding is editable).
 */
async function moveDemoFunding(projectIds: string[]): Promise<void> {
  for (const projectId of projectIds) {
    await prisma.projectFunding.deleteMany({ where: { projectId, grantId: "seed-grant-digital-fy26" } });
    await prisma.projectFunding.upsert({
      where: { projectId_grantId: { projectId, grantId: COMMUNITY_GRANT_ID } },
      update: {},
      create: { projectId, grantId: COMMUNITY_GRANT_ID, amount: "500000.00" },
    });
  }
}

async function main(): Promise<void> {
  assertSeedAllowed();
  await communityGrant();
  const adminId = await userId("admin@nirman.org");
  const partnershipId = await userId("partnership@nirman.org");
  const opsId = await userId("ops@nirman.org");
  const project = "seed-project-nir-2026-01";
  if (!(await prisma.project.findUnique({ where: { id: project } }))) {
    throw new Error("Run npm run db:seed first: demo project NIR-2026-01 is missing.");
  }

  // NIR-2026-01: an overdue milestone with an activity still in progress.
  await once(prisma.milestone.findUnique({ where: { id: "demo-ms-survey" } }), () =>
    prisma.milestone.create({
      data: {
        id: "demo-ms-survey",
        projectId: project,
        title: "Baseline learning survey",
        targetDate: daysFrom(-10),
        sortOrder: 3,
        activities: { create: { id: "demo-act-survey", title: "Survey students in both schools", ownerId: opsId } },
      },
    })
  );
  await once(prisma.plannedValue.findFirst({ where: { kpiId: "seed-kpi-students", periodStart: monthStart(0) } }), () =>
    prisma.plannedValue.create({ data: { kpiId: "seed-kpi-students", periodStart: monthStart(0), plannedValue: "400" } })
  );
  await approvedSubmission(
    {
      id: "demo-sub-last-month",
      projectId: project,
      periodStart: lastMonthStart,
      periodEnd: lastMonthEnd,
      submittedAt: daysFrom(-3),
      submittedById: opsId,
      notes: "Both schools running two batches. Survey delayed: printed forms arrived late.",
      kpiValues: {
        create: [
          { kpiId: "seed-kpi-students", siteId: "seed-site-hadapsar", value: "180" },
          { kpiId: "seed-kpi-students", siteId: "seed-site-wagholi", value: "165" },
          { kpiId: "seed-kpi-training", siteId: "seed-site-hadapsar", value: "6" },
          { kpiId: "seed-kpi-training", siteId: "seed-site-wagholi", value: "4" },
        ],
      },
      activityStates: {
        create: [
          { activityId: "seed-activity-training", state: "IN_PROGRESS", note: "Second batch started" },
          { activityId: "demo-act-survey", state: "IN_PROGRESS", note: "Forms printed" },
        ],
      },
    },
    partnershipId
  );

  // NIR-2026-04: on track.
  await demoProject({
    id: "demo-project-skilling",
    code: "NIR-2026-04",
    name: "Youth Skilling Centre - Satara",
    description: "Six-month IT and retail skills course for young people.",
    adminId,
    members: [
      { userId: partnershipId, role: "PARTNERSHIP_MANAGER" },
      { userId: opsId, role: "OPS_MANAGER" },
    ],
    kpi: { id: "demo-kpi-certified", name: "Trainees certified", unit: "trainees", target: "120" },
    milestone: { id: "demo-ms-batch2", title: "Second batch graduates", inDays: 45 },
  });
  await approvedSubmission(
    {
      id: "demo-sub-skilling",
      projectId: "demo-project-skilling",
      periodStart: lastMonthStart,
      periodEnd: lastMonthEnd,
      submittedAt: daysFrom(-5),
      submittedById: opsId,
      notes: "First batch certified.",
      kpiValues: { create: [{ kpiId: "demo-kpi-certified", value: "58" }] },
    },
    partnershipId
  );

  // NIR-2026-05: stale. Ops is not a member, so ops cannot open it.
  await demoProject({
    id: "demo-project-health",
    code: "NIR-2026-05",
    name: "Mobile Health Camps - Nashik",
    description: "Monthly health camps in 12 villages.",
    adminId,
    members: [{ userId: partnershipId, role: "PARTNERSHIP_MANAGER" }],
    kpi: { id: "demo-kpi-screened", name: "People screened", unit: "people", target: "3000" },
    milestone: { id: "demo-ms-camps", title: "Twelve camps held", inDays: 60 },
  });
  await approvedSubmission(
    {
      id: "demo-sub-health",
      projectId: "demo-project-health",
      periodStart: monthStart(-2),
      periodEnd: new Date(lastMonthStart.getTime() - DAY),
      submittedAt: daysFrom(-30),
      submittedById: partnershipId,
      kpiValues: { create: [{ kpiId: "demo-kpi-screened", value: "940" }] },
    },
    adminId
  );

  await moveDemoFunding(["demo-project-skilling", "demo-project-health"]);
  console.log("Seeded demo progress: NIR-2026-01 (overdue), NIR-2026-04 (on track), NIR-2026-05 (stale).");
}

main()
  .catch((error: unknown) => {
    console.error("Failed to seed demo progress:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
