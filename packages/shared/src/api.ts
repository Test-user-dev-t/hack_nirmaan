/** Shapes exchanged between the web app and the API. Dates are strings, decimals are strings. */
import type {
  KpiAggregation,
  KpiType,
  MilestoneStatus,
  ProjectRole,
  ProjectStatus,
  ReportingFrequency,
} from "./enums";
import type { AuthenticatedUser } from "./permissions";
import type { Role } from "./roles";

export type ApiErrorCode =
  | "unauthenticated"
  | "forbidden"
  | "not_found"
  | "validation_failed"
  | "invalid_input"
  | "bad_request"
  | "unsupported_media_type"
  | "payload_too_large"
  | "rate_limited"
  | "internal_error";

/** Every API error, except Better Auth's own and the health probe, uses this shape. */
export interface ApiErrorBody {
  error: {
    code: ApiErrorCode;
    message: string;
    fieldErrors?: Record<string, string>;
  };
}

export interface MeResponse {
  user: AuthenticatedUser;
  sessionId: string;
}

export interface ProjectListItem {
  id: string;
  code: string;
  name: string;
  status: ProjectStatus;
  partners: string[];
  nextMilestoneDate: string | null;
}

export interface CommitmentDto {
  id: string;
  version: number;
  targetValue: string;
  deadline: string;
  reason: string;
  createdAt: string;
  changedByName: string;
}

export interface MilestoneDto {
  id: string;
  title: string;
  description: string | null;
  targetDate: string;
  status: MilestoneStatus;
}

export interface KpiDto {
  id: string;
  name: string;
  unit: string;
  type: KpiType;
  aggregation: KpiAggregation;
  frequency: ReportingFrequency;
  milestoneTitle: string | null;
  /** Latest commitment version. */
  current: CommitmentDto | null;
  /** Newest first. */
  commitments: CommitmentDto[];
}

export interface ProjectDetail {
  id: string;
  code: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  startDate: string;
  endDate: string;
  partners: string[];
  funding: {
    grantId: string;
    partnerName: string;
    grantTitle: string;
    currency: string;
    amount: string;
  }[];
  members: { id: string; name: string; email: string; role: ProjectRole }[];
  milestones: MilestoneDto[];
  kpis: KpiDto[];
}

export interface CreateProjectOptions {
  grants: { id: string; label: string }[];
  users: { id: string; name: string; email: string; role: Role }[];
}
