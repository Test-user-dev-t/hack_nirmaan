import { ROLE_LABELS, type TeamDto } from "@nirman/shared";
import { StaffAssignmentForm, TeamForm, type StaffAssignment } from "@/components/requirements/admin-forms";
import { readWorkflow, readWorkflowList } from "@/components/requirements/workflow-api";
import { panelClass, WorkflowEmpty, WorkflowPage } from "@/components/requirements/workflow-ui";

export default async function TeamsPage() {
  const teams = await readWorkflowList<TeamDto, "teams">("/api/teams", "teams");
  const people = teams && await readWorkflow<{ staff: StaffAssignment[] }>("/api/people");

  return (
    <WorkflowPage title="Teams and job titles" description="Organise staff within their existing access roles.">
      {teams ? (
        <>
          <details className={panelClass}>
            <summary className="cursor-pointer font-semibold">Create a team</summary>
            <div className="mt-3"><TeamForm /></div>
          </details>
          <section aria-labelledby="teams-heading" className="space-y-3">
            <h2 id="teams-heading" className="text-lg font-semibold">Teams</h2>
            {teams.length ? (
              <ul className="space-y-3">
                {teams.map((team) => (
                  <li key={team.id} className={panelClass}>
                    <details>
                      <summary className="cursor-pointer break-words font-semibold">{team.name} · {ROLE_LABELS[team.role]}</summary>
                      <div className="mt-3"><TeamForm key={team.updatedAt} team={team} /></div>
                    </details>
                  </li>
                ))}
              </ul>
            ) : <WorkflowEmpty>No teams have been created yet.</WorkflowEmpty>}
          </section>
          <section aria-labelledby="staff-heading" className="space-y-3">
            <h2 id="staff-heading" className="text-lg font-semibold">Staff assignments</h2>
            {people?.staff.length ? (
              <ul className="space-y-3">
                {people.staff.map((staff) => (
                  <li key={staff.id} className={panelClass}>
                    <details>
                      <summary className="cursor-pointer break-words font-semibold">
                        {staff.name} · {staff.jobTitle ?? ROLE_LABELS[staff.role]}{staff.disabledAt && " · Deactivated"}
                      </summary>
                      <div className="mt-3 space-y-2">
                        <p className="break-all text-sm">{staff.email} · {ROLE_LABELS[staff.role]}</p>
                        {staff.disabledAt ? (
                          <p className="text-sm">{teams.find(({ id }) => id === staff.teamId)?.name ?? "No team"}</p>
                        ) : <StaffAssignmentForm staff={staff} teams={teams} />}
                      </div>
                    </details>
                  </li>
                ))}
              </ul>
            ) : <WorkflowEmpty>No staff accounts to assign.</WorkflowEmpty>}
          </section>
        </>
      ) : <WorkflowEmpty>No teams are available yet.</WorkflowEmpty>}
    </WorkflowPage>
  );
}
