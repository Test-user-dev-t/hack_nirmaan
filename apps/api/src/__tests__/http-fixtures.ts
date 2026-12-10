import { randomUUID } from "node:crypto";
import type { Role } from "@nirman/shared";
import { hashPassword } from "better-auth/crypto";
import type { Express } from "express";
import request from "supertest";
import { prisma } from "@/lib/db";

export const AUTH_ORIGIN = new URL(process.env.BETTER_AUTH_URL || "http://localhost:3000").origin;
export const TEST_PASSWORD = "RouteTest123!";

export async function truncateFixtures(): Promise<void> {
  await prisma.$executeRaw`TRUNCATE TABLE "partner", "user" RESTART IDENTITY CASCADE`;
}

export async function createLogin(role: Role, id: string) {
  const email = `${id}@nirman.org`;
  const password = await hashPassword(TEST_PASSWORD);
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.create({ data: { id, name: id, email, role, emailVerified: true } });
    await tx.account.create({
      data: {
        id: randomUUID(),
        accountId: id,
        providerId: "credential",
        userId: id,
        password,
      },
    });
    return user;
  });
}

export function signIn(app: Express, email: string, password = TEST_PASSWORD) {
  return request(app).post("/api/auth/sign-in/email").set("Origin", AUTH_ORIGIN).send({ email, password });
}

export async function signedIn(app: Express, email: string) {
  const response = await signIn(app, email).expect(200);
  const header = response.headers["set-cookie"];
  const cookies = Array.isArray(header) ? header : [header ?? ""];
  const sessionCookie = cookies.find((cookie) => /^(?:__Secure-)?better-auth\.session_token=/.test(cookie))?.split(";", 1)[0];
  if (!sessionCookie) throw new Error("Sign-in did not issue a session cookie.");
  // The app normally sits behind the web origin. Forward the signed cookie ourselves because
  // Supertest's loopback HTTP transport will not replay cookies issued for an HTTPS origin.
  return request.agent(app).set("Cookie", sessionCookie);
}

export type SignedInClient = Awaited<ReturnType<typeof signedIn>>;
