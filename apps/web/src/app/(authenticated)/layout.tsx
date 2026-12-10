import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { AppShell } from "@/components/layout/app-shell";
import { requireServerSession } from "@/lib/session";

export default async function AuthenticatedLayout({ children }: { children: ReactNode }) {
  const [{ user }, jar] = await Promise.all([requireServerSession(), cookies()]);
  const sidebarCollapsed = jar.get("nirmaan-sidebar")?.value === "collapsed";

  return (
    <AppShell user={user} sidebarCollapsed={sidebarCollapsed}>
      {children}
    </AppShell>
  );
}
