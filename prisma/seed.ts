import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "better-auth/crypto";
import type { Role } from "../src/lib/validation";
import { assertSeedAllowed } from "../src/modules/auth/seed-guard";

const prisma = new PrismaClient();

interface SeedUser {
  email: string;
  name: string;
  role: Role;
  password: string;
}

const DEMO_USERS: readonly SeedUser[] = [
  {
    email: "admin@nirman.org",
    name: "Admin Coordinator",
    role: "admin",
    password: "NirmanDemo123!",
  },
  {
    email: "partnership@nirman.org",
    name: "Partnership Lead",
    role: "partnership",
    password: "NirmanDemo123!",
  },
  {
    email: "ops@nirman.org",
    name: "Field Operations",
    role: "ops",
    password: "NirmanDemo123!",
  },
];

async function upsertDemoUser(demo: SeedUser): Promise<void> {
  const passwordHash = await hashPassword(demo.password);
  const existing = await prisma.user.findUnique({
    where: { email: demo.email },
  });

  if (existing) {
    await prisma.user.update({
      where: { id: existing.id },
      data: { name: demo.name, role: demo.role, emailVerified: true },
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
    return;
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
}

async function main(): Promise<void> {
  assertSeedAllowed();
  for (const demo of DEMO_USERS) {
    await upsertDemoUser(demo);
  }
  console.log("Seeded demo users: admin@nirman.org, partnership@nirman.org, ops@nirman.org");
}

main()
  .catch((error: unknown) => {
    console.error("Failed to seed database:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
