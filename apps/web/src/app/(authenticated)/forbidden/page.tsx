import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import type { Role } from "@nirman/shared";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { homeForRole } from "@/lib/navigation";
import { requireServerSession } from "@/lib/session";

const ROLE_NAMES: Record<Role, string> = {
  admin: "Admin",
  partnership: "Partnership",
  ops: "Operations (ops)",
  field: "Field coordinator",
  donor: "Funder contact",
};

const RULES = [
  ["Admin", "Sees every project. Creates projects, records funds and spending, reviews and generates reports."],
  ["Partnership", "Sees projects they are a member of. Creates projects, manages partners and grants, reviews updates, records funds received and generates donor reports."],
  ["Operations (ops)", "Submits progress, checks field updates, records spending and assigns tasks on their projects."],
  ["Field coordinator", "Works on assigned tasks and reports progress for their site."],
  ["Funder contact", "Views verified progress and issued reports for projects their organisation funds."],
] as const;

/** Shown when someone opens a page their role or project membership does not allow. */
export default async function ForbiddenPage() {
  const { user } = await requireServerSession();
  return (
    <>
      <div className="mx-auto max-w-xl rounded-xl border border-slate-200 bg-white px-6 py-10 text-center shadow-card">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50 text-indigo-700" aria-hidden="true">
          <ShieldAlert className="h-6 w-6" />
        </span>
        <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-indigo-700">Error 403</p>
        <h1 className="mt-1 text-xl font-semibold text-slate-900">You do not have access to this page</h1>
        <p className="mt-2 text-sm text-slate-600">
          You are signed in as {user.name} with the <strong className="font-semibold text-slate-800">{ROLE_NAMES[user.role]}</strong> role.
          Projects are only visible to their members, and some actions depend on your role.
        </p>
        <div className="mt-6">
          <Link href={homeForRole(user.role)} className={buttonVariants()}>
            Go to your workspace
          </Link>
        </div>
      </div>

      <Card className="mx-auto max-w-xl">
        <CardHeader>
          <CardTitle>Who can do what</CardTitle>
          <CardDescription>Ask a project manager to add you to the project if you need access.</CardDescription>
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
