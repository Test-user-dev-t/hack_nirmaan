import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { requireServerSession } from "@/lib/session";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const { user } = await requireServerSession();
  if (user.role !== "admin") redirect("/forbidden");

  return children;
}
