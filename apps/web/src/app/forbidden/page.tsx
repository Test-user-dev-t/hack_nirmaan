import Link from "next/link";
import type { Role } from "@nirman/shared";
import { AppHeader } from "@/components/app-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireServerSession } from "@/lib/session";

const ROLE_NAMES: Record<Role, string> = { admin: "Admin", partnership: "Partnership", ops: "Operations (ops)" };

const RULES = [
  ["Admin", "Sees every project. Creates projects, records funds and spending, reviews and generates reports."],
  ["Partnership", "Sees projects they are a member of. Creates projects, manages partners and grants, reviews updates, records funds received and generates donor reports."],
  ["Operations (ops)", "Sees projects they are a member of. Submits progress, corrects their updates and records spending."],
] as const;

/** Shown when someone opens a page their role or project membership does not allow. */
export default async function ForbiddenPage() {
  const { user } = await requireServerSession();
  return (
    <div className="min-h-screen bg-slate-50">
      <AppHeader user={user} />
      <main className="mx-auto max-w-2xl space-y-4 px-4 py-8 sm:px-6">
        <p className="text-sm font-semibold text-red-700">Error 403</p>
        <h1 className="text-2xl font-semibold">You do not have access to this page</h1>
        <p className="text-sm text-slate-700">
          You are signed in as {user.name} with the <strong>{ROLE_NAMES[user.role]}</strong> role. Projects are only
          visible to their members, and some actions depend on your role. If you need access, ask an admin to add you to
          the project.
        </p>
        <Card>
          <CardHeader>
            <CardTitle>Who can do what</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="space-y-3 text-sm">
              {RULES.map(([role, text]) => (
                <div key={role}>
                  <dt className="font-semibold">{role}</dt>
                  <dd className="text-slate-700">{text}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
        <Link href="/dashboard" className="text-sm text-teal-800 underline">
          Go to your dashboard
        </Link>
      </main>
    </div>
  );
}
