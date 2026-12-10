import Link from "next/link";
import { redirect } from "next/navigation";
import { FIELD_SETUP_ROLES, hasRole, homePathFor, isStaffRole, type CheckQueueItem, type PageInfo } from "@nirman/shared";
import { OpsWorkspace } from "@/components/ops/ops-workspace";
import type { OperationsProject } from "@/components/ops/work-types";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

export default async function OpsPage({ searchParams }: { searchParams: Promise<{ cursor?: string }> }) {
  const { user } = await requireServerSession();
  if (!isStaffRole(user.role)) redirect(homePathFor(user.role));
  if (!hasRole(user, FIELD_SETUP_ROLES)) redirect("/forbidden");

  const { cursor } = await searchParams;
  const query = new URLSearchParams({ limit: "50" });
  if (cursor) query.set("cursor", cursor);
  const [{ projects, month }, { queue, page }] = await Promise.all([
    apiGet<{ projects: OperationsProject[]; month: { start: string; end: string } }>("/api/ops/work"),
    apiGet<{ queue: CheckQueueItem[]; page: PageInfo }>(`/api/checks/queue?${query}`),
  ]);

  return (
    <>
      <PageHeader title="Operations workspace" crumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Operations" }]}
        description="Check field updates, resolve blockers and follow up on overdue work." />
      {cursor ? <Link href="/ops" className={buttonVariants({ variant: "outline" })}>Back to oldest first checks</Link> : null}
      <OpsWorkspace month={month} projects={projects} checks={queue} page={page} isEscalatedChecker={user.role === "partnership"} />
    </>
  );
}
