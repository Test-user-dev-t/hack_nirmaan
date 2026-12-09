import { Users } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PROJECT_ROLE_LABELS, type ProjectDetail } from "@nirman/shared";


export function TeamSection({ project }: { project: ProjectDetail }) {
  if (project.members.length === 0) {
    return <EmptyState icon={Users} title="No members yet" description="Only members can see and work on this project." />;
  }
  return (
    <section aria-label="Team" className="space-y-3">
      <p className="text-sm text-muted-foreground">Only these people (and admins) can see this project.</p>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {project.members.map((member) => (
          <li key={member.id}>
            <Card className="flex items-center gap-4 p-5">
<Avatar name={member.name} size="lg" />
              <div className="min-w-0 text-sm">
                <p className="font-medium text-foreground">{member.name}</p>
                <p className="truncate text-muted-foreground">{member.email}</p>
                <Badge variant="secondary" className="mt-1">{PROJECT_ROLE_LABELS[member.role]}</Badge>
              </div>
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
}
