import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { prisma } from "@/lib/db";

/**
 * Single setting controlling whether X-Forwarded-* proxy headers are trusted
 * for HTTPS and host detection behind a reverse proxy or ingress.
 */
export function shouldTrustProxyHeaders(
  env: Record<string, string | undefined> = process.env
): boolean {
  return env.TRUST_PROXY === "true";
}

/**
 * Better Auth server configuration backed by Prisma + PostgreSQL.
 * Role is stored on the user record and never accepted from client sign-up input.
 */
export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  emailAndPassword: {
    enabled: true,
  },
  user: {
    additionalFields: {
      role: {
        type: "string",
        required: true,
        defaultValue: "ops",
        input: false,
      },
    },
  },
  advanced: {
    trustedProxyHeaders: shouldTrustProxyHeaders(),
  },
  plugins: [nextCookies()],
});
