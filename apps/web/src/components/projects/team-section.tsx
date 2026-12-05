import { Users } from "lucide-react";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PROJECT_ROLE_LABELS, type ProjectDetail } from "@nirman/shared";

function initials(name: string): string {
  return name.split(/\s+/).map((part) => part[0] ?? "").join("").slice(0, 2).toUpperCase();
}

export function TeamSection({ project }: { project: ProjectDetail }) {
  if (project.members.length === 0) {
    return <EmptyState icon={Users} title="No members yet" description="Only members can see and work on this project." />;
  }
  return (
    <section aria-label="Team" className="space-y-3">
      <p className="text-sm text-slate-500">Only these people (and admins) can see this project.</p>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {project.members.map((member) => (
          <li key={member.id}>
            <Card className="flex items-center gap-4 p-5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-sm font-semibold text-indigo-700" aria-hidden="true">
                {initials(member.name)}
              </span>
              <div className="min-w-0 text-sm">
                <p className="font-medium text-slate-900">{member.name}</p>
                <p className="truncate text-slate-500">{member.email}</p>
                <p className="mt-1 inline-block rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-600">{PROJECT_ROLE_LABELS[member.role]}</p>
              </div>
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
}
