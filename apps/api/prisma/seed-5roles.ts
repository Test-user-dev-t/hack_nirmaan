import { Prisma, PrismaClient } from "@prisma/client";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { toDateOnly, type Role } from "@nirman/shared";
import { assertSeedAllowed } from "../src/modules/auth/seed-guard";
import { today } from "../src/modules/projects/today";

interface DemoUser {
  role: Role;
  name: string;
  email: string;
}

const users: DemoUser[] = [
  { role: "admin", name: "Ananya Rao", email: "demo.admin@nirman.org" },
  { role: "partnership", name: "Priya Sharma", email: "demo.partnership@nirman.org" },
  { role: "ops", name: "Rajesh Nair", email: "demo.ops@nirman.org" },
  { role: "field", name: "Sunita Jadhav", email: "demo.field@nirman.org" },
  { role: "donor", name: "Meera Kulkarni", email: "demo.donor@example.org" },
];

const partnerId = "seed-5roles-partner";
const grantId = "seed-5roles-grant";
const projectId = "seed-5roles-project";
const siteId = "seed-5roles-site";
const milestoneId = "seed-5roles-milestone";
const activityId = "seed-5roles-activity";
const submissionId = "seed-5roles-submission";
const userId = (role: Role): string => `seed-5roles-user-${role}`;

function calendarDates() {
  const date = today();
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  return {
    monthKey: toDateOnly(date).slice(0, 7),
    periodStart: new Date(Date.UTC(year, month - 1, 1)),
    periodEnd: new Date(Date.UTC(year, month, 0)),
    instalmentDue: new Date(Date.UTC(year, month, 15)),
    reportDue: new Date(Date.UTC(year, month + 1, 0)),
    projectEnd: new Date(Date.UTC(year + 1, month + 1, 0)),
  };
}

async function seedUser(tx: Prisma.TransactionClient, demo: DemoUser, password: string): Promise<void> {
  const id = userId(demo.role);
  await tx.user.upsert({
    where: { id },
    update: {},
    create: { id, ...demo, emailVerified: true },
  });

  const credentialId = `seed-5roles-credential-${demo.role}`;
  const account = await tx.account.findUnique({ where: { id: credentialId } });
  if (account?.password && await verifyPassword({ hash: account.password, password })) return;

  const hash = await hashPassword(password);
  await tx.account.upsert({
    where: { id: credentialId },
    update: { password: hash },
    create: { id: credentialId, accountId: id, userId: id, providerId: "credential", password: hash },
  });
}

async function seedProject(tx: Prisma.TransactionClient, dates: ReturnType<typeof calendarDates>): Promise<void> {
  await tx.partner.upsert({
    where: { id: partnerId },
    update: {},
    create: { id: partnerId, name: "Saksham CSR Foundation", kind: "FOUNDATION" },
  });
  const contact = { partnerId, userId: userId("donor") };
  await tx.partnerContact.upsert({
    where: { partnerId_userId: contact },
    update: {},
    create: { ...contact, canSeeFinancials: true, invitedById: userId("admin") },
  });
  await tx.donorGrant.upsert({
    where: { id: grantId },
    update: {},
    create: {
      id: grantId,
      partnerId,
      title: "Saksham Digital Classrooms Grant",
      totalAmount: "2500000",
      startDate: dates.periodStart,
    },
  });
  await tx.project.upsert({
    where: { id: projectId },
    update: {},
    create: {
      id: projectId,
      code: "NIR-DEMO-01",
      name: "Project Saksham — Digital Classrooms",
      description: "Set up digital classrooms in government schools and support teachers to run them.",
      status: "ACTIVE",
      siteLabel: "School",
      startDate: dates.periodStart,
      endDate: dates.projectEnd,
      createdById: userId("partnership"),
      funding: { create: { grantId, amount: "1000000" } },
    },
  });
  await tx.site.upsert({
    where: { id: siteId },
    update: {},
    create: { id: siteId, projectId, name: "Hadapsar school", district: "Pune", state: "Maharashtra" },
  });
  await tx.projectMember.createMany({
    data: [
      { projectId, userId: userId("partnership"), role: "PARTNERSHIP_MANAGER" },
      { projectId, userId: userId("ops"), role: "OPS_MANAGER" },
      { projectId, userId: userId("field"), role: "FIELD", siteId },
    ],
    skipDuplicates: true,
  });
  await tx.milestone.upsert({
    where: { id: milestoneId },
    update: {},
    create: { id: milestoneId, projectId, title: "Open the first digital classroom", targetDate: dates.reportDue },
  });
  await tx.activity.upsert({
    where: { id: activityId },
    update: {},
    create: {
      id: activityId,
      milestoneId,
      siteId,
      title: "Run the first digital learning session",
      ownerId: userId("field"),
      dueDate: dates.reportDue,
    },
  });

  const indicators = [
    { name: "Students enrolled", unit: "students", type: "OUTPUT", aggregation: "CUMULATIVE", target: "200", value: "42" },
    { name: "Digital learning sessions held", unit: "sessions", type: "ACTIVITY", aggregation: "INCREMENTAL", target: "24", value: "1" },
  ] as const;
  const values: Prisma.SubmissionKpiValueCreateWithoutSubmissionInput[] = [];
  for (const { target, value, ...indicator } of indicators) {
    const kpi = await tx.kpi.upsert({
      where: { projectId_name: { projectId, name: indicator.name } },
      update: {},
      create: {
        ...indicator,
        projectId,
        milestoneId,
        commitments: {
          create: {
            version: 1,
            targetValue: target,
            deadline: dates.projectEnd,
            reason: "Initial donor agreement",
            changedById: userId("partnership"),
          },
        },
      },
    });
    values.push({ kpi: { connect: { id: kpi.id } }, site: { connect: { id: siteId } }, value });
  }

  // The same submission and its review history survive a rerun.
  if (!(await tx.submission.findUnique({ where: { id: submissionId }, select: { id: true } }))) {
    await tx.submission.create({
      data: {
        id: submissionId,
        projectId,
        siteId,
        periodStart: dates.periodStart,
        periodEnd: dates.periodEnd,
        submittedById: userId("field"),
        notes: "The first digital learning session ran at Hadapsar school. We enrolled 42 students.",
        kpiValues: { create: values },
        activityStates: { create: { activityId, state: "COMPLETED" } },
      },
    });
  }
}

async function seedSchedule(tx: Prisma.TransactionClient, dates: ReturnType<typeof calendarDates>): Promise<void> {
  const createdById = userId("partnership");
  const kind = await tx.reportKind.findFirstOrThrow({
    where: { archivedAt: null },
    orderBy: [{ sortOrder: "asc" }, { key: "asc" }],
    select: { id: true },
  });
  await tx.reportDue.createMany({
    data: {
      id: `seed-5roles-report-due-${dates.monthKey}`,
      projectId,
      grantId,
      kindId: kind.id,
      periodStart: dates.periodStart,
      periodEnd: dates.periodEnd,
      dueOn: dates.reportDue,
      createdById,
    },
    skipDuplicates: true,
  });

  // Share the API's grant lock so a concurrent schedule change cannot exceed the grant total.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`grant-schedule:${grantId}`}))`;
  const id = `seed-5roles-instalment-${dates.monthKey}`;
  if (await tx.grantInstalment.findUnique({ where: { id }, select: { id: true } })) return;

  const amount = new Prisma.Decimal("10000");
  const { totalAmount } = await tx.donorGrant.findUniqueOrThrow({ where: { id: grantId } });
  const { _sum } = await tx.grantInstalment.aggregate({
    where: { grantId, cancelledAt: null },
    _sum: { amount: true },
  });
  if (amount.add(_sum.amount ?? 0).gt(totalAmount)) {
    throw new Error("The demo instalment would exceed the grant total.");
  }
  await tx.grantInstalment.create({
    data: { id, grantId, label: "Classroom equipment instalment", amount, dueOn: dates.instalmentDue, createdById },
  });
}

async function main(): Promise<void> {
  assertSeedAllowed();
  const password = process.env.DEMO_PASSWORD || "NirmanDemo123!";
  const dates = calendarDates();
  const prisma = new PrismaClient();
  try {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('seed-5roles'))`;
      for (const demo of users) await seedUser(tx, demo, password);
      await seedProject(tx, dates);
      await seedSchedule(tx, dates);
    }, { timeout: 30_000 });
    console.log(`Seeded five demo logins, NIR-DEMO-01 and the ${dates.monthKey} calendar dates.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error("Failed to seed the five-role demo:", error);
  process.exitCode = 1;
});
