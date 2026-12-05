import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./auth";
import type { AuthenticatedUser } from "@/lib/permissions";
import { parseRole } from "@/lib/validation";

export interface ServerSession {
  user: AuthenticatedUser;
  sessionId: string;
}

/** Resolve the current authenticated session from request headers, or null. */
export async function getServerSession(): Promise<ServerSession | null> {
  const result = await auth.api.getSession({
    headers: await headers(),
  });

  if (!result) {
    return null;
  }

  const parsedRole = parseRole(result.user.role);
  if (!parsedRole) {
    return null;
  }

  return {
    sessionId: result.session.id,
    user: {
      id: result.user.id,
      email: result.user.email,
      name: result.user.name,
      role: parsedRole,
    },
  };
}

/** Require an authenticated session in a Server Component, redirecting to /login otherwise. */
export async function requireServerSession(): Promise<ServerSession> {
  const session = await getServerSession();
  if (!session) {
    redirect("/login");
  }
  return session;
}
