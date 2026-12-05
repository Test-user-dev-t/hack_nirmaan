import { requireServerSession } from "@/modules/auth/session";
import type { Role } from "@/lib/validation";
import { AppHeader } from "@/components/app-header";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const ROLE_SUMMARIES: Record<Role, { title: string; description: string }> = {
  admin: {
    title: "Administration workspace",
    description:
      "Manage organization staff, project assignments, and reporting settings.",
  },
  partnership: {
    title: "Partnerships workspace",
    description:
      "Review field updates, approve verified progress, and prepare donor reports.",
  },
  ops: {
    title: "Field operations workspace",
    description:
      "Submit activity updates, site progress, and aggregate beneficiary numbers.",
  },
};

/** Protected dashboard route; redirects unauthenticated visitors to /login. */
export default async function DashboardPage() {
  const session = await requireServerSession();
  const summary = ROLE_SUMMARIES[session.user.role];

  return (
    <div className="min-h-screen bg-slate-50">
      <AppHeader user={session.user} />
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <Card>
          <CardHeader>
            <CardTitle>{summary.title}</CardTitle>
            <CardDescription>{summary.description}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-slate-700">
            <p>
              Signed in as <span className="font-medium">{session.user.name}</span>{" "}
              ({session.user.email}).
            </p>
            <p>
              Project modules will appear here once the data model is finalized.
            </p>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
