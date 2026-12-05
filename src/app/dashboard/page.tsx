import { requireServerSession } from "@/modules/auth/session";
import { listPhotosForUser } from "@/modules/storage/queries";
import Link from "next/link";
import type { Role } from "@/lib/validation";
import { AppHeader } from "@/components/app-header";
import { PhotoUploadCard } from "@/components/photo-upload-card";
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
  const initialPhotos = await listPhotosForUser(session.user);

  return (
    <div className="min-h-screen bg-slate-50">
      <AppHeader user={session.user} />
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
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
              <Link href="/projects" className="font-medium text-teal-800 underline">
                View your projects
              </Link>
            </p>
          </CardContent>
        </Card>

        <PhotoUploadCard initialPhotos={initialPhotos} />
      </main>
    </div>
  );
}
