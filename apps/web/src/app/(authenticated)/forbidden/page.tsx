import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { homePathFor, type Role } from "@nirman/shared";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireServerSession } from "@/lib/session";

const ROLE_NAMES: Record<Role, string> = {
  admin: "System Admin",
  partnership: "Partnership manager",
  ops: "Operations manager",
  field: "Field coordinator",
  donor: "Funder contact",
};

const RULES = [
  ["System Admin", "Sees every project. Manages user accounts, roles, catalog lists, and the immutable audit log, plus supports project operations."],
  ["Partnership manager", "Sees assigned projects. Manages CSR partners, grants, programmes, commitments, final submission reviews, expense checks, and donor reports."],
  ["Operations manager", "Sees assigned projects. Sets up sites and activities, performs first checks on field updates, submits progress, and records spending."],
  ["Field coordinator", "Restricted to their assigned site. Submits monthly site updates, photo evidence, and ground-level blockers."],
  ["Funder contact", "Read-only external portal scoped to funded projects, verified KPIs, consented evidence, and issued reports."],
] as const;

/** Shown when someone opens a page their role or project membership does not allow. */
export default async function ForbiddenPage() {
  const { user } = await requireServerSession();
  const home = homePathFor(user.role);

  return (
    <>
      <div className="mx-auto max-w-xl rounded-xl border border-slate-200 bg-white px-6 py-10 text-center shadow-card">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600" aria-hidden="true">
          <ShieldAlert className="h-6 w-6" />
        </span>
        <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-red-700">Error 403</p>
        <h1 className="mt-1 text-xl font-semibold text-slate-900">You do not have access to this page</h1>
        <p className="mt-2 text-sm text-slate-600">
          You are signed in as {user.name} with the <strong className="font-semibold text-slate-800">{ROLE_NAMES[user.role]}</strong> role.
          Projects are only visible to their members, and some actions depend on your role.
        </p>
        <div className="mt-6">
          <Link href={home} className={buttonVariants()}>
            Go to workspace
          </Link>
        </div>
      </div>

      <Card className="mx-auto max-w-xl">
        <CardHeader>
          <CardTitle>Who can do what</CardTitle>
          <CardDescription>Ask an administrator to adjust your role or project membership if needed.</CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="space-y-3 text-sm">
            {RULES.map(([role, text]) => (
              <div key={role}>
                <dt className="font-semibold text-slate-900">{role}</dt>
                <dd className="text-slate-600">{text}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>
    </>
  );
}
