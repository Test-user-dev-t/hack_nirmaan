import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { requireServerSession } from "@/lib/session";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const { user } = await requireServerSession();
  if (user.role !== "admin") redirect("/forbidden");

  return (
    <div className="space-y-6 rounded-xl bg-surface p-2 sm:p-4">
      {children}
    </div>
  );
}
