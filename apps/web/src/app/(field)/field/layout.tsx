import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { FieldShell } from "@/components/field/field-shell";
import { Alert } from "@/components/ui/alert";
import { requireServerSession } from "@/lib/session";

export const metadata: Metadata = { title: "ImpactHub Field" };

export default async function FieldLayout({ children }: { children: ReactNode }) {
  const { user } = await requireServerSession();
  if (user.role !== "field") {
    return (
      <main className="mx-auto max-w-[420px] space-y-4 p-4">
        <h1 className="text-xl font-semibold">Access restricted</h1>
        <Alert variant="error" role="alert">This area is for field staff.</Alert>
        <Link className="inline-flex min-h-11 items-center underline" href="/">Back to your workspace</Link>
      </main>
    );
  }
  return <FieldShell>{children}</FieldShell>;
}
