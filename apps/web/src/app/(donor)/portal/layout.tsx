import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { requireServerSession } from "@/lib/session";

export default async function DonorLayout({ children }: { children: ReactNode }) {
  const { user } = await requireServerSession();
  if (user.role !== "donor") redirect("/forbidden");
  return <AppShell user={user}>{children}</AppShell>;
}
