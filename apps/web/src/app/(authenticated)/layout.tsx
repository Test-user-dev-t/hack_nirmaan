import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { SessionUnavailable } from "@/components/layout/session-unavailable";
import { ApiRequestError } from "@/lib/api-error";
import { getServerSession } from "@/lib/session";

export default async function AuthenticatedLayout({ children }: { children: ReactNode }) {
  const { session, issue } = await getServerSession().then(
    (session) => ({ session, issue: null }),
    (error: unknown) => ({ session: null, issue: { forbidden: error instanceof ApiRequestError && error.status === 403 } }),
  );
  if (issue) {
    return (
      <main className="impacthub grid min-h-dvh place-items-center bg-background p-4 text-foreground">
        <SessionUnavailable forbidden={issue.forbidden} />
      </main>
    );
  }
  if (!session) redirect("/login");

  return <AppShell user={session.user}>{children}</AppShell>;
}
