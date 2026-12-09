import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { FieldShell } from "@/components/field/field-shell";
import { requireServerSession } from "@/lib/session";

export const metadata: Metadata = { title: "ImpactHub Field" };

export default async function FieldLayout({ children }: { children: ReactNode }) {
  const { user } = await requireServerSession();
  if (user.role !== "field") redirect("/forbidden");
  return <FieldShell>{children}</FieldShell>;
}
