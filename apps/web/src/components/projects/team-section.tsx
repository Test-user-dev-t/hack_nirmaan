import { Users } from "lucide-react";
import { PROJECT_ROLE_LABELS, type ProjectDetail } from "@nirman/shared";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";

/** Clean project roster table grouped with role badges. */
export function TeamSection({ project }: { project: ProjectDetail }) {
  if (project.members.length === 0) {
    return <EmptyState icon={Users} title="No members yet" description="Only assigned members and admins can inspect this project." />;
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader>
        <CardTitle>Project team ({project.members.length})</CardTitle>
        <CardDescription>Assigned staff and site coordinators with access to this project (admins have org-wide read access).</CardDescription>
      </CardHeader>
      <Table caption="Project team members">
        <THead>
          <tr>
            <TH>Member</TH>
            <TH className="hidden sm:table-cell">Email</TH>
            <TH>Project role</TH>
          </tr>
        </THead>
        <TBody>
          {project.members.map((member) => (
            <TR key={member.id}>
              <TD>
                <div className="flex items-center gap-3">
                  <Avatar name={member.name} size="sm" />
                  <div className="min-w-0">
                    <p className="font-medium text-ink">{member.name}</p>
                    <p className="truncate text-xs text-ink-3 sm:hidden">{member.email}</p>
                  </div>
                </div>
              </TD>
              <TD className="hidden text-ink-2 sm:table-cell">{member.email}</TD>
              <TD>
                <Badge variant="secondary">{PROJECT_ROLE_LABELS[member.role]}</Badge>
              </TD>
            </TR>
          ))}
        </TBody>
      </Table>
    </Card>
  );
}
