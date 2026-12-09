import type { IncomingHttpHeaders } from "node:http";
import { fromNodeHeaders } from "better-auth/node";
import { parseRole, type MeResponse } from "@nirman/shared";
import { auth } from "./auth";

export type ServerSession = MeResponse;

export interface ResolvedSession {
  session: ServerSession | null;
  /** Set-Cookie values Better Auth wants sent back, for example when it extends a session. */
  setCookies: string[];
}

/** Resolve the signed-in user from request headers. A user with an unknown role has no session. */
export async function resolveSession(
  requestHeaders: IncomingHttpHeaders
): Promise<ResolvedSession> {
  const { headers, response } = await auth.api.getSession({
    headers: fromNodeHeaders(requestHeaders),
    returnHeaders: true,
  });
  const setCookies = headers.getSetCookie();
  const role = response ? parseRole(response.user.role) : null;
  if (!response || !role || response.user.disabledAt) {
    return { session: null, setCookies };
  }

  const { id, email, name } = response.user;
  return {
    session: { sessionId: response.session.id, user: { id, email, name, role } },
    setCookies,
  };
}
