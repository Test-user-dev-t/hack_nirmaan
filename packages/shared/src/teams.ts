import { z } from "zod";
import { pageQuerySchema } from "./pagination";
import { idSchema, requiredText } from "./projects";

export const TEAM_ROLES = ["partnership", "ops"] as const;
export const teamRoleSchema = z.enum(TEAM_ROLES);
export type TeamRole = z.infer<typeof teamRoleSchema>;

export const createTeamSchema = z.strictObject({
  name: requiredText("Team name", 120),
  role: teamRoleSchema,
});

export const updateTeamSchema = createTeamSchema.pick({ name: true });

export const assignUserTeamSchema = z.strictObject({
  teamId: idSchema.nullable().optional(),
  jobTitle: requiredText("Job title", 120).nullable().optional(),
}).refine((data) => Object.keys(data).length > 0, { message: "Change the team or job title." });

export const teamListQuerySchema = pageQuerySchema.extend({ role: teamRoleSchema.optional() }).strict();

export type CreateTeamInput = z.input<typeof createTeamSchema>;
export type UpdateTeamInput = z.input<typeof updateTeamSchema>;
export type AssignUserTeamInput = z.input<typeof assignUserTeamSchema>;

export interface TeamDto {
  id: string;
  name: string;
  role: TeamRole;
  createdAt: string;
  updatedAt: string;
}
