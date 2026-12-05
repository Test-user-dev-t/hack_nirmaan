import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PROJECT_ROLE_LABELS } from "@/modules/projects/labels";
import type { ProjectDetail } from "@/modules/projects/queries";

export function TeamSection({ project }: { project: ProjectDetail }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Team</CardTitle>
      </CardHeader>
      <CardContent>
        {project.members.length === 0 ? (
          <p className="text-sm text-slate-600">No members yet.</p>
        ) : (
          <ul className="divide-y divide-slate-200">
            {project.members.map((member) => (
              <li key={member.id} className="py-3 text-sm">
                <p className="font-medium">{member.user.name}</p>
                <p className="break-words text-slate-600">{member.user.email}</p>
                <p className="text-slate-600">{PROJECT_ROLE_LABELS[member.role]}</p>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
