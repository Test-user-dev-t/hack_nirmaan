import { z } from "zod";
import { pageQuerySchema } from "./pagination";
import { idSchema, requiredText } from "./projects";
import { staffRoleSchema } from "./roles";

export const teamParamsSchema = z.strictObject({ id: idSchema });
export const teamUserParamsSchema = z.strictObject({ userId: idSchema });
export const teamQuerySchema = pageQuerySchema.extend({ role: staffRoleSchema.optional() }).strict();

export const createTeamSchema = z.strictObject({
  name: requiredText("Team name", 120),
  role: staffRoleSchema,
});

export const updateTeamSchema = createTeamSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  "Provide at least one field to update."
);

export const updateUserTeamSchema = z.strictObject({
  teamId: idSchema.nullable().optional(),
  jobTitle: requiredText("Job title", 120).nullable().optional(),
}).refine((data) => Object.keys(data).length > 0, "Provide a team or job title to update.");

export type CreateTeamInput = z.input<typeof createTeamSchema>;
export type UpdateUserTeamInput = z.input<typeof updateUserTeamSchema>;

export interface TeamDto extends CreateTeamInput {
  id: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserTeamDto {
  userId: string;
  teamId: string | null;
  jobTitle: string | null;
}
