import { z } from "zod";
import { parseDateOnly } from "./dates";
import type { ProjectRole } from "./enums";
import type { PageInfo } from "./pagination";
import { idSchema } from "./projects";
import type { Role } from "./roles";

export const assignableProjectRoleSchema = z.enum(
  ["PARTNERSHIP_MANAGER", "OPS_MANAGER", "FIELD"],
  "Choose a project role."
);

/** Assign an existing user to a project (staff project-wide or field user at one site). */
export const addProjectMemberSchema = z
  .object({
    userId: idSchema,
    role: assignableProjectRoleSchema,
    siteId: idSchema.nullable().optional().transform((v) => v ?? null),
  })
  .refine((data) => (data.role === "FIELD" ? data.siteId !== null : data.siteId === null), {
    path: ["siteId"],
    message: "Field members require a site; project-wide roles must not specify a site.",
  });

export type AddProjectMemberInput = z.input<typeof addProjectMemberSchema>;

export interface ProjectMemberCandidateDto {
  id: string;
  name: string;
  email: string;
}

export interface ProjectMemberCandidatesResponse {
  candidates: ProjectMemberCandidateDto[];
  page: PageInfo;
}

export interface ProjectMemberDto {
  id: string;
  projectId: string;
  userId: string;
  name: string;
  email: string;
  orgRole: Role;
  projectRole: ProjectRole;
  siteId: string | null;
  siteName: string | null;
  disabledAt: string | null;
  createdAt: string;
}

/** Query filters for the admin-only audit log feed. */
export const auditQuerySchema = z.object({
  entityType: z.string().trim().min(1).max(64).optional(),
  entityId: z.string().trim().min(1).max(64).optional(),
  actorId: z.string().trim().min(1).max(64).optional(),
  action: z.string().trim().min(1).max(64).optional(),
  from: z.iso.date("From date must be valid (YYYY-MM-DD).").transform(parseDateOnly).optional(),
  to: z.iso.date("To date must be valid (YYYY-MM-DD).").transform(parseDateOnly).optional(),
  cursor: idSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export type AuditQueryInput = z.input<typeof auditQuerySchema>;

export interface AuditLogEntry {
  id: string;
  actorId: string | null;
  actorName: string | null;
  actorEmail: string | null;
  actorRole: Role | null;
  entityType: string;
  entityId: string;
  action: string;
  beforeJson: unknown;
  afterJson: unknown;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
}

export interface AuditLogResponse {
  entries: AuditLogEntry[];
  nextCursor: string | null;
}
