import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "better-auth/crypto";
import type { Role } from "@nirman/shared";
import { seedDemoOpportunities } from "./seed-opportunities";
import { seedDemoWorkflows } from "./seed-workflows";
import { assertSeedAllowed } from "../src/modules/auth/seed-guard";

const prisma = new PrismaClient();

interface SeedUser {
  email: string;
  name: string;
  role: Role;
  password: string;
}

// Local default. On any server people can reach (the Azure sandbox), set SEED_PASSWORD so the demo
// accounts do not use a password that is public in this repository.
const DEMO_PASSWORD = process.env.SEED_PASSWORD?.trim() || "NirmanDemo123!";

const DEMO_USERS: readonly SeedUser[] = [
  {
    email: "admin@nirman.org",
    name: "Admin Coordinator",
    role: "admin",
    password: DEMO_PASSWORD,
  },
  {
    email: "partnership@nirman.org",
    name: "Partnership Lead",
    role: "partnership",
    password: DEMO_PASSWORD,
  },
  {
    email: "ops@nirman.org",
    name: "Field Operations",
    role: "ops",
    password: DEMO_PASSWORD,
  },
  {
    email: "field.hadapsar@nirman.org",
    name: "Sunita Jadhav",
    role: "field",
    password: "NirmanDemo123!",
  },
];

async function upsertDemoUser(demo: SeedUser): Promise<string> {
  const passwordHash = await hashPassword(demo.password);
  const existing = await prisma.user.findUnique({
    where: { email: demo.email },
  });

  if (existing) {
    await prisma.user.update({
      where: { id: existing.id },
      data: {
        name: demo.name,
        role: demo.role,
        emailVerified: true,
        disabledAt: null,
        disabledReason: null,
        disabledById: null,
      },
    });

    const credentialAccount = await prisma.account.findFirst({
      where: { userId: existing.id, providerId: "credential" },
    });

    if (credentialAccount) {
      await prisma.account.update({
        where: { id: credentialAccount.id },
        data: { password: passwordHash },
      });
    } else {
      await prisma.account.create({
        data: {
          id: randomUUID(),
          accountId: existing.id,
          providerId: "credential",
          userId: existing.id,
          password: passwordHash,
        },
      });
    }
    return existing.id;
  }

  const userId = randomUUID();
  await prisma.user.create({
    data: {
      id: userId,
      name: demo.name,
      email: demo.email,
      emailVerified: true,
      role: demo.role,
    },
  });

  await prisma.account.create({
    data: {
      id: randomUUID(),
      accountId: userId,
      providerId: "credential",
      userId,
      password: passwordHash,
    },
  });

  return userId;
}

async function ensureCommitmentVersionOne(params: {
  kpiId: string;
  targetValue: string;
  deadline: Date;
  changedById: string;
}): Promise<void> {
  // commitment_version is append-only: never update an existing row.
  const existing = await prisma.commitmentVersion.findUnique({
    where: {
      kpiId_version: {
        kpiId: params.kpiId,
        version: 1,
      },
    },
  });

  if (!existing) {
    await prisma.commitmentVersion.create({
      data: {
        kpiId: params.kpiId,
        version: 1,
        targetValue: params.targetValue,
        deadline: params.deadline,
        reason: "Initial donor agreement",
        changedById: params.changedById,
      },
    });
  }
}

async function seedDemoProject(userIds: {
  adminId: string;
  partnershipId: string;
  opsId: string;
}): Promise<void> {
  const partner = await prisma.partner.upsert({
    where: { id: "seed-partner-sahyog" },
    update: {
      name: "Sahyog Foundation",
      contactName: "Meera Kulkarni",
      contactEmail: "grants@sahyog.example.org",
    },
    create: {
      id: "seed-partner-sahyog",
      name: "Sahyog Foundation",
      contactName: "Meera Kulkarni",
      contactEmail: "grants@sahyog.example.org",
    },
  });

  const grant = await prisma.donorGrant.upsert({
    where: { id: "seed-grant-digital-fy26" },
    update: {
      partnerId: partner.id,
      title: "Digital Classrooms Grant FY26",
      agreementRef: "SAH-CSR-2026-01",
      totalAmount: "2500000.00",
      currency: "INR",
      startDate: new Date("2026-04-01"),
      endDate: new Date("2027-03-31"),
    },
    create: {
      id: "seed-grant-digital-fy26",
      partnerId: partner.id,
      title: "Digital Classrooms Grant FY26",
      agreementRef: "SAH-CSR-2026-01",
      totalAmount: "2500000.00",
      currency: "INR",
      startDate: new Date("2026-04-01"),
      endDate: new Date("2027-03-31"),
    },
  });

  const project = await prisma.project.upsert({
    where: { code: "NIR-2026-01" },
    update: {
      name: "Digital Learning Centres - Pune",
      description:
        "Equip 10 government schools with digital classrooms and teacher training.",
      status: "ACTIVE",
      startDate: new Date("2026-04-01"),
      endDate: new Date("2027-03-31"),
    },
    create: {
      id: "seed-project-nir-2026-01",
      code: "NIR-2026-01",
      name: "Digital Learning Centres - Pune",
      description:
        "Equip 10 government schools with digital classrooms and teacher training.",
      status: "ACTIVE",
      startDate: new Date("2026-04-01"),
      endDate: new Date("2027-03-31"),
      createdById: userIds.adminId,
    },
  });

  await prisma.projectFunding.upsert({
    where: {
      projectId_grantId: {
        projectId: project.id,
        grantId: grant.id,
      },
    },
    update: { amount: "2500000.00" },
    create: {
      projectId: project.id,
      grantId: grant.id,
      amount: "2500000.00",
    },
  });

  const memberships: Array<{
    userId: string;
    role: "PARTNERSHIP_MANAGER" | "OPS_MANAGER" | "VIEWER";
  }> = [
    { userId: userIds.adminId, role: "PARTNERSHIP_MANAGER" },
    { userId: userIds.partnershipId, role: "PARTNERSHIP_MANAGER" },
    { userId: userIds.opsId, role: "OPS_MANAGER" },
  ];

  for (const membership of memberships) {
    await prisma.projectMember.upsert({
      where: {
        projectId_userId: {
          projectId: project.id,
          userId: membership.userId,
        },
      },
      update: { role: membership.role },
      create: {
        projectId: project.id,
        userId: membership.userId,
        role: membership.role,
      },
    });
  }

  await prisma.milestone.upsert({
    where: { id: "seed-ms-1" },
    update: {
      projectId: project.id,
      title: "Phase 1: School setup and hardware installation",
      targetDate: new Date("2026-07-31"),
      sortOrder: 1,
    },
    create: {
      id: "seed-ms-1",
      projectId: project.id,
      title: "Phase 1: School setup and hardware installation",
      targetDate: new Date("2026-07-31"),
      sortOrder: 1,
    },
  });

  const milestone2 = await prisma.milestone.upsert({
    where: { id: "seed-ms-2" },
    update: {
      projectId: project.id,
      title: "Phase 2: Teacher training and student enrollment",
      targetDate: new Date("2026-12-31"),
      sortOrder: 2,
    },
    create: {
      id: "seed-ms-2",
      projectId: project.id,
      title: "Phase 2: Teacher training and student enrollment",
      targetDate: new Date("2026-12-31"),
      sortOrder: 2,
    },
  });

  const cumulativeKpi = await prisma.kpi.upsert({
    where: {
      projectId_name: {
        projectId: project.id,
        name: "Students enrolled",
      },
    },
    update: {
      milestoneId: milestone2.id,
      unit: "students",
      type: "OUTCOME",
      aggregation: "CUMULATIVE",
      frequency: "MONTHLY",
    },
    create: {
      id: "seed-kpi-students",
      projectId: project.id,
      milestoneId: milestone2.id,
      name: "Students enrolled",
      unit: "students",
      type: "OUTCOME",
      aggregation: "CUMULATIVE",
      frequency: "MONTHLY",
    },
  });

  const incrementalKpi = await prisma.kpi.upsert({
    where: {
      projectId_name: {
        projectId: project.id,
        name: "Teacher training sessions held",
      },
    },
    update: {
      milestoneId: milestone2.id,
      unit: "sessions",
      type: "ACTIVITY",
      aggregation: "INCREMENTAL",
      frequency: "MONTHLY",
    },
    create: {
      id: "seed-kpi-training",
      projectId: project.id,
      milestoneId: milestone2.id,
      name: "Teacher training sessions held",
      unit: "sessions",
      type: "ACTIVITY",
      aggregation: "INCREMENTAL",
      frequency: "MONTHLY",
    },
  });

  await ensureCommitmentVersionOne({
    kpiId: cumulativeKpi.id,
    targetValue: "500.0000",
    deadline: new Date("2026-12-31"),
    changedById: userIds.partnershipId,
  });

  await ensureCommitmentVersionOne({
    kpiId: incrementalKpi.id,
    targetValue: "24.0000",
    deadline: new Date("2026-12-31"),
    changedById: userIds.partnershipId,
  });
}

/** Sites, activities and one approved update, so progress reporting can be tried locally. */
async function seedDemoReporting(userIds: {
  partnershipId: string;
  opsId: string;
}): Promise<void> {
  const projectId = "seed-project-nir-2026-01";
  const sites = [
    { id: "seed-site-hadapsar", name: "Hadapsar school" },
    { id: "seed-site-wagholi", name: "Wagholi school" },
  ];
  for (const site of sites) {
    await prisma.site.upsert({
      where: { id: site.id },
      update: { name: site.name },
      create: { ...site, projectId, district: "Pune", state: "Maharashtra" },
    });
  }

  const activities = [
    { id: "seed-activity-training", title: "Run teacher training sessions", sortOrder: 1 },
    { id: "seed-activity-enrolment", title: "Enrol students at each school", sortOrder: 2 },
  ];
  for (const activity of activities) {
    await prisma.activity.upsert({
      where: { id: activity.id },
      update: { title: activity.title },
      create: { ...activity, milestoneId: "seed-ms-2", ownerId: userIds.opsId },
    });
  }

  // Submissions and reviews are append-only: create once, never update.
  const submissionId = "seed-submission-april";
  if (await prisma.submission.findUnique({ where: { id: submissionId } })) return;
  await prisma.submission.create({
    data: {
      id: submissionId,
      projectId,
      periodStart: new Date("2026-04-01"),
      periodEnd: new Date("2026-04-30"),
      submittedById: userIds.opsId,
      notes: "Demo data: first month of enrolment.",
      kpiValues: {
        create: sites.map((site) => ({
          kpiId: "seed-kpi-students",
          siteId: site.id,
          value: "120",
        })),
      },
      reviews: { create: { reviewerId: userIds.partnershipId, decision: "APPROVED" } },
    },
  });
}

async function main(): Promise<void> {
  assertSeedAllowed();
  const userIdsByRole = new Map<Role, string>();
  for (const demo of DEMO_USERS) {
    const id = await upsertDemoUser(demo);
    userIdsByRole.set(demo.role, id);
  }

  const adminId = userIdsByRole.get("admin");
  const partnershipId = userIdsByRole.get("partnership");
  const opsId = userIdsByRole.get("ops");
  const fieldId = userIdsByRole.get("field");
  if (!adminId || !partnershipId || !opsId || !fieldId) {
    throw new Error("Missing required demo user IDs after seeding users.");
  }

  await seedDemoProject({ adminId, partnershipId, opsId });
  await seedDemoReporting({ partnershipId, opsId });
  await seedDemoWorkflows(prisma, { adminId, partnershipId, opsId, fieldId });
  await seedDemoOpportunities(prisma, { partnershipId, opsId });
  console.log(
    "Seeded demo users (admin, partnership, ops, field), project NIR-2026-01, workflow examples and seven pipeline stages."
  );
}

main()
  .catch((error: unknown) => {
    console.error("Failed to seed database:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
