/**
 * Demo progress for the dashboard and reports. Run after `npm run db:seed`.
 * Insert-only: rows are created once, keyed by fixed ids, and never updated.
 * Dates are relative to today, so the demo looks the same whenever it is seeded.
 *
 * - NIR-2026-01 (seed project): an approved update last month, and an overdue milestone.
 * - NIR-2026-04 Youth Employment Programme, Hyderabad: on track. Funded by a second CSR partner.
 * - NIR-2026-05 Community Health Camps, Visakhapatnam: stale (last update 30 days ago). Uses a distinct Operations manager so the primary demo Ops account has no access.
 * - History: three earlier approved months on NIR-2026-01, so trends have shape.
 * - One update on NIR-2026-04 waiting for review (the demo test uses NIR-2026-01, not this one).
 * - Money received and spent on all three projects, within each grant allocation.
 */
import { PrismaClient, type Prisma } from "@prisma/client";
import type { ExpenseCategory } from "@nirman/shared";
import { assertSeedAllowed } from "../src/modules/auth/seed-guard";
import { encodeExpense } from "../src/modules/money/encoding";
import { seedDemoUser, seedFieldAndDonorDemo } from "./seed-roles";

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
  partnershipId: string;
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
        createdById: params.partnershipId,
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
              create: { version: 1, targetValue: params.kpi.target, deadline: monthStart(9), reason: "Initial donor agreement", changedById: params.partnershipId },
            },
          },
        },
      },
    })
  );
}

const COMMUNITY_GRANT_ID = "demo-grant-community-fy26";
const DECCAN_PARTNER_ID = "demo-partner-deccan";

/** A second grant for the two extra projects, so no grant is allocated beyond its total. */
async function communityGrant(): Promise<void> {
  // A second, fictional CSR partner, so partner pages and reports have more than one funder to show.
  const partner = { name: "Deccan Technologies Foundation", contactName: "Arjun Rao", contactEmail: "csr@deccantech.example.org" };
  await prisma.partner.upsert({ where: { id: DECCAN_PARTNER_ID }, update: partner, create: { id: DECCAN_PARTNER_ID, ...partner } });
  const data = {
    partnerId: DECCAN_PARTNER_ID,
    title: "Community Programmes Grant FY26",
    agreementRef: "DTF-CSR-2026-02",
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

/** Never put a demo date in the future: the API refuses money dated after today. */
const notAfterToday = (date: Date) => (date > today ? today : date);

/** Earlier approved months for NIR-2026-01. Cumulative values rise up to last month's 180 / 165. */
async function earlierMonths(projectId: string, opsId: string, reviewerId: string): Promise<void> {
  const months = [
    { offset: -4, hadapsar: "130", wagholi: "125", trainingH: "2", trainingW: "1", note: "Enrolment drive in both schools." },
    { offset: -3, hadapsar: "150", wagholi: "140", trainingH: "2", trainingW: "2", note: "Second batch enrolled. Two teachers trained on the new syllabus." },
    { offset: -2, hadapsar: "165", wagholi: "150", trainingH: "2", trainingW: "1", note: "Attendance steady at 88%. Wagholi lab closed one week for repairs." },
  ];
  for (const m of months) {
    const start = monthStart(m.offset);
    const end = new Date(monthStart(m.offset + 1).getTime() - DAY);
    await approvedSubmission(
      {
        id: `demo-sub-history-${-m.offset}`,
        projectId,
        periodStart: start,
        periodEnd: end,
        submittedAt: new Date(end.getTime() + 3 * DAY),
        submittedById: opsId,
        notes: m.note,
        kpiValues: {
          create: [
            { kpiId: "seed-kpi-students", siteId: "seed-site-hadapsar", value: m.hadapsar },
            { kpiId: "seed-kpi-students", siteId: "seed-site-wagholi", value: m.wagholi },
            { kpiId: "seed-kpi-training", siteId: "seed-site-hadapsar", value: m.trainingH },
            { kpiId: "seed-kpi-training", siteId: "seed-site-wagholi", value: m.trainingW },
          ],
        },
      },
      reviewerId
    );
  }
}

/** One update waiting for review, so the review queue and "Your work" have something in them. */
async function waitingForReview(opsId: string): Promise<void> {
  const start = monthStart(0);
  await once(prisma.submission.findUnique({ where: { id: "demo-sub-skilling-pending" } }), () =>
    prisma.submission.create({
      data: {
        id: "demo-sub-skilling-pending",
        projectId: "demo-project-skilling",
        periodStart: start,
        periodEnd: today < start ? start : today,
        submittedById: opsId,
        notes: "Second batch sat the final assessment; 9 more trainees certified. Certificates to be handed over next week.",
        kpiValues: { create: [{ kpiId: "demo-kpi-certified", value: "67" }] },
      },
    })
  );
}

interface Receipt { id: string; projectId: string; grantId: string; amount: string; on: Date; reference: string }
interface Expense { id: string; projectId: string; amount: string; on: Date; category: ExpenseCategory; description: string; milestoneId?: string }

/** Money received from the donor and spent by the team. Amounts stay well inside each allocation. */
async function money(partnershipId: string, opsId: string, healthOpsId: string): Promise<void> {
  const receipts: Receipt[] = [
    { id: "demo-rcpt-pune-1", projectId: "seed-project-nir-2026-01", grantId: "seed-grant-digital-fy26", amount: "1000000.00", on: new Date("2026-04-15"), reference: "SAH-CSR-2026-01/T1" },
    { id: "demo-rcpt-pune-2", projectId: "seed-project-nir-2026-01", grantId: "seed-grant-digital-fy26", amount: "750000.00", on: new Date("2026-09-10"), reference: "SAH-CSR-2026-01/T2" },
    { id: "demo-rcpt-satara-1", projectId: "demo-project-skilling", grantId: COMMUNITY_GRANT_ID, amount: "250000.00", on: monthStart(-5), reference: "DTF-CSR-2026-02/T1" },
    { id: "demo-rcpt-nashik-1", projectId: "demo-project-health", grantId: COMMUNITY_GRANT_ID, amount: "200000.00", on: monthStart(-5), reference: "DTF-CSR-2026-02/T1" },
  ];
  const expenses: Expense[] = [
    { id: "demo-exp-pune-tablets", projectId: "seed-project-nir-2026-01", amount: "620000.00", on: new Date("2026-06-12"), category: "Equipment", description: "Tablets and charging racks for both schools", milestoneId: "seed-ms-1" },
    { id: "demo-exp-pune-internet", projectId: "seed-project-nir-2026-01", amount: "36000.00", on: new Date("2026-09-05"), category: "Administration", description: "Internet connection, six months" },
    { id: "demo-exp-pune-trainers", projectId: "seed-project-nir-2026-01", amount: "120000.00", on: new Date("2026-10-20"), category: "Training", description: "Trainer fees for teacher training" },
    { id: "demo-exp-pune-forms", projectId: "seed-project-nir-2026-01", amount: "18500.00", on: lastMonthStart, category: "Materials", description: "Printing baseline survey forms", milestoneId: "demo-ms-survey" },
    { id: "demo-exp-satara-course", projectId: "demo-project-skilling", amount: "140000.00", on: monthStart(-2), category: "Materials", description: "Course material and assessment fees" },
    { id: "demo-exp-nashik-camps", projectId: "demo-project-health", amount: "165000.00", on: monthStart(-2), category: "Staff", description: "Doctors' fees and medicines for six camps" },
  ];
  for (const r of receipts) {
    await once(prisma.fundReceipt.findUnique({ where: { id: r.id } }), () =>
      prisma.fundReceipt.create({
        data: { id: r.id, projectId: r.projectId, grantId: r.grantId, amount: r.amount, receivedOn: notAfterToday(r.on), reference: r.reference, recordedById: partnershipId },
      })
    );
  }
  for (const e of expenses) {
    await once(prisma.expenseEntry.findUnique({ where: { id: e.id } }), () =>
      prisma.expenseEntry.create({
        data: {
          id: e.id,
          projectId: e.projectId,
          milestoneId: e.milestoneId ?? null,
          amount: e.amount,
          spentOn: notAfterToday(e.on),
          description: encodeExpense(e.category, e.description),
          recordedById: e.projectId === "demo-project-health" ? healthOpsId : opsId,
        },
      })
    );
  }
}

async function main(): Promise<void> {
  assertSeedAllowed();
  await communityGrant();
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
    name: "Youth Employment Programme - Hyderabad",
    description: "Three-month job-readiness and IT skills course for young people, with placement support.",
    partnershipId,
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

  // NIR-2026-05 stays outside the primary demo Ops account's project list.
  const healthOpsId = await seedDemoUser(prisma, "health.ops@nirman.org", "Health Programme Operations", "ops");
  await demoProject({
    id: "demo-project-health",
    code: "NIR-2026-05",
    name: "Community Health Camps - Visakhapatnam",
    description: "Monthly health screening camps in 12 coastal villages.",
    partnershipId,
    members: [
      { userId: partnershipId, role: "PARTNERSHIP_MANAGER" },
      { userId: healthOpsId, role: "OPS_MANAGER" },
    ],
    kpi: { id: "demo-kpi-screened", name: "People screened", unit: "people", target: "3000" },
    milestone: { id: "demo-ms-camps", title: "Twelve camps held", inDays: 60 },
  });
  // Add the Operations seat on installations that already have this demo project.
  await prisma.projectMember.createMany({
    data: { projectId: "demo-project-health", userId: healthOpsId, role: "OPS_MANAGER" },
    skipDuplicates: true,
  });
  await approvedSubmission(
    {
      id: "demo-sub-health",
      projectId: "demo-project-health",
      periodStart: monthStart(-2),
      periodEnd: new Date(lastMonthStart.getTime() - DAY),
      submittedAt: daysFrom(-30),
      submittedById: healthOpsId,
      kpiValues: { create: [{ kpiId: "demo-kpi-screened", value: "940" }] },
    },
    partnershipId
  );

  await moveDemoFunding(["demo-project-skilling", "demo-project-health"]);
  await earlierMonths(project, opsId, partnershipId);
  await waitingForReview(opsId);
  await money(partnershipId, opsId, healthOpsId);
  await seedFieldAndDonorDemo(prisma);
  console.log("Seeded demo progress: NIR-2026-01 (overdue, 5 months of history), NIR-2026-04 (on track, 1 update waiting for review), NIR-2026-05 (stale); money on all three.");
}

main()
  .catch((error: unknown) => {
    console.error("Failed to seed demo progress:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
