import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { homePathFor } from "@nirman/shared";
import { requireServerSession } from "@/lib/session";

export default async function PortalLayout({ children }: { children: ReactNode }) {
  const { user } = await requireServerSession();
  if (user.role !== "donor") redirect(homePathFor(user.role));

  return <div className="mx-auto max-w-6xl space-y-6 print:max-w-none">{children}</div>;
}
