import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { requireServerSession } from "@/lib/session";

export default async function AuthenticatedLayout({ children }: { children: ReactNode }) {
  const { user } = await requireServerSession();

  return <AppShell user={user}>{children}</AppShell>;
}
