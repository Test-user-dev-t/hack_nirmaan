"use client";

import {
  createTeamSchema, resolveEscalationSchema, ROLES, ROLE_LABELS, updateTeamSchema, updateUserTeamSchema,
  type StaffMemberSummary, type TeamDto, type UserTeamDto,
} from "@nirman/shared";
import { Field, fieldsClass, formText, Notes, parseForm, patchWorkflow, Select, submitWorkflow, WorkflowForm } from "./workflow-form";

export type StaffAssignment = StaffMemberSummary & Partial<Omit<UserTeamDto, "userId">>;

export function ResolveEscalationForm({ id }: { id: string }) {
  return (
    <WorkflowForm label="Resolve escalation" onSave={(form) => submitWorkflow(
      `/api/escalations/${encodeURIComponent(id)}/resolve`, resolveEscalationSchema,
      { resolution: formText(form, "resolution") },
    )}>
      <Notes label="Resolution note" name="resolution" maxLength={2000} required />
    </WorkflowForm>
  );
}

export function TeamForm({ team }: { team?: TeamDto }) {
  return (
    <WorkflowForm label={team ? "Save team" : "Create team"} reset={!team}
      onSave={async (form) => {
        const input = { name: formText(form, "name"), role: formText(form, "role") };
        if (team) {
          await patchWorkflow(`/api/teams/${encodeURIComponent(team.id)}`, parseForm(updateTeamSchema, input));
        } else {
          await submitWorkflow("/api/teams", createTeamSchema, input);
        }
      }}>
      <div className={fieldsClass}>
        <Field label="Team name" name="name" maxLength={120} defaultValue={team?.name} required />
        <Select label="Staff role" name="role" defaultValue={team?.role ?? ""} required>
          <option value="" disabled>Choose a role</option>
          {ROLES.map((role) => <option key={role} value={role}>{ROLE_LABELS[role]}</option>)}
        </Select>
      </div>
    </WorkflowForm>
  );
}

export function StaffAssignmentForm({ staff, teams }: { staff: StaffAssignment; teams: TeamDto[] }) {
  return (
    <WorkflowForm label="Save team and job title" onSave={async (form) => {
      const body = parseForm(updateUserTeamSchema, {
        teamId: formText(form, "teamId") || null,
        jobTitle: formText(form, "jobTitle") || null,
      });
      await patchWorkflow(`/api/people/${encodeURIComponent(staff.id)}/team`, body);
    }}>
      <div className={fieldsClass}>
        <Select label="Team" name="teamId" defaultValue={staff.teamId ?? ""}>
          <option value="">No team</option>
          {teams.filter(({ role }) => role === staff.role).map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
        </Select>
        <Field label="Job title (optional)" name="jobTitle" maxLength={120} defaultValue={staff.jobTitle ?? ""} />
      </div>
    </WorkflowForm>
  );
}
