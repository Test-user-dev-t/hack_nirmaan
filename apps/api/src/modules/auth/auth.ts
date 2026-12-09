import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { prismaAdapter } from "better-auth/adapters/prisma";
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
        disabledAt: {
          type: "date",
          required: false,
          input: false,
        },
      },
    },
    databaseHooks: {
      session: {
        create: {
          before: async (session) => {
            const target = await prisma.user.findUnique({
              where: { id: session.userId },
              select: { disabledAt: true },
            });
            if (target?.disabledAt) {
              throw new APIError("FORBIDDEN", {
                message: "Your account has been suspended. Contact an administrator.",
              });
            }
            return { data: session };
          },
        },
      },
    },
    advanced: {
      trustedProxyHeaders: shouldTrustProxyHeaders(env),
    },
  });
}

export const auth = createAuth();
