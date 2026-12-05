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
 * Build the Better Auth server instance from environment config.
 * Public self-registration is disabled: users are provisioned only by seed or admin.
 */
export function createAuth(
  env: Record<string, string | undefined> = process.env
) {
  const baseURL = env.BETTER_AUTH_URL?.trim() || undefined;
  const secret = env.BETTER_AUTH_SECRET?.trim() || undefined;

  return betterAuth({
    ...(baseURL ? { baseURL } : {}),
    ...(secret ? { secret } : {}),
    database: prismaAdapter(prisma, {
      provider: "postgresql",
    }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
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
      trustedProxyHeaders: shouldTrustProxyHeaders(env),
    },
    plugins: [nextCookies()],
  });
}

export const auth = createAuth();
