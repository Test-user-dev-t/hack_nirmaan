/** Shapes exchanged between the web app and the API. Dates are strings, decimals are strings. */
import type {
  ActivityState,
  ProjectHealth,
  ReviewDecision,
  SubmissionState,
  KpiAggregation,
  KpiType,
  FundOrigin,
  PartnerKind,
  MilestoneStatus,
  ProjectRole,
  ProjectStatus,
  ReportingFrequency,
} from "./enums";
import type { AuthenticatedUser } from "./permissions";
import type { Role } from "./roles";
import type { CommentTargetKind } from "./reviews";
import type { ReportData } from "./reports";
import type { Baseline } from "./submissions";
import type { PageInfo } from "./pagination";

export type ApiErrorCode =
  | "unauthenticated"
  | "forbidden"
  | "not_found"
  | "validation_failed"
  | "invalid_input"
  | "bad_request"
  | "unsupported_media_type"
  | "payload_too_large"
  | "conflict"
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

export interface ProgrammeRef {
  id: string;
  name: string;
}

export type HealthCounts = Record<ProjectHealth, number>;

export interface ProjectListItem {
  id: string;
  code: string;
  name: string;
  status: ProjectStatus;
  health: ProjectHealth;
  programme: ProgrammeRef | null;
  partners: string[];
  nextMilestoneDate: string | null;
}

export interface ProjectListResponse {
  projects: ProjectListItem[];
  page: PageInfo;
  /** Counts across all visible rows matching search, programme and state, before health filtering. */
  healthCounts: HealthCounts;
  programmes: ProgrammeRef[];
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
  /** What one place of work is called in this project: "School", "Village", "Lake". */
  siteLabel: string;
  /** The program template the project was started from, if any. */
  programName: string | null;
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
  /** Program templates a new project can start from. */
  programs: { id: string; name: string; siteLabel: string }[];
}

export interface SubmissionListItem {
  id: string;
  periodStart: string;
  periodEnd: string;
  submittedAt: string;
  submittedByName: string;
  state: SubmissionState;
  /** The submission this one corrects. */
  supersedesId: string | null;
  /** The newer submission that corrects this one. */
  supersededById: string | null;
  photoCount: number;
}

export interface SubmissionDetail extends SubmissionListItem {
  notes: string | null;
  values: { kpiName: string; unit: string; siteName: string | null; value: string }[];
  activities: { title: string; state: ActivityState; note: string | null }[];
  evidence: { id: string; fileName: string; consentForReports: boolean; readUrl: string }[];
  /** Newest first. The first one decides the state. */
  reviews: ReviewDto[];
}

export interface ReviewDto {
  id: string;
  decision: ReviewDecision;
  comment: string | null;
  reviewerName: string;
  decidedAt: string;
}

export interface CommentTarget {
  kind: CommentTargetKind;
  id: string;
  label: string;
}

export interface CommentDto {
  id: string;
  body: string;
  isBlocker: boolean;
  authorName: string;
  createdAt: string;
  resolvedAt: string | null;
  resolvedByName: string | null;
  target: CommentTarget;
  /** The site a field coordinator raised it about, if any. */
  siteName: string | null;
}

export interface CommentsResponse {
  comments: CommentDto[];
  /** What can be commented on in this view. */
  targets: CommentTarget[];
}

export interface ReviewQueueItem {
  submissionId: string;
  projectId: string;
  projectCode: string;
  projectName: string;
  periodStart: string;
  periodEnd: string;
  submittedAt: string;
  submittedByName: string;
  isCorrection: boolean;
}

/** Everything the "submit progress" form needs. */
export interface SubmissionFormContext {
  today: string;
  kpis: { id: string; name: string; unit: string; aggregation: KpiAggregation }[];
  sites: { id: string; name: string }[];
  activities: { id: string; title: string; milestoneTitle: string; siteName: string | null }[];
  baselines: Baseline[];
  /** Filled in when correcting an earlier submission. */
  correcting: {
    id: string;
    periodStart: string;
    periodEnd: string;
    notes: string;
    values: { kpiId: string; siteId: string | null; value: string }[];
    activities: { activityId: string; state: ActivityState; note: string | null }[];
    photoCount: number;
  } | null;
}

export interface ProjectHealthRow {
  id: string;
  code: string;
  name: string;
  programme: ProgrammeRef | null;
  partners: string[];
  status: ProjectHealth;
  /** Plain-language reasons, most severe first. Empty when on track. */
  reasons: string[];
  latestSubmissionAt: string | null;
  /** Approved progress against target for each KPI, so the dashboard needs no call per project. */
  kpis: KpiProgress[];
}

export interface ProgrammeHealth {
  programme: ProgrammeRef | null;
  healthCounts: HealthCounts;
}

export interface DashboardSummary {
  today: string;
  counts: {
    projects: number;
    milestonesDueNext30Days: number;
    overdueMilestones: number;
    staleProjects: number;
  };
  projects: ProjectHealthRow[];
  programmeHealth: ProgrammeHealth[];
  /** Projects that are not on track, most severe first. */
  needsAttention: ProjectHealthRow[];
}

export interface KpiProgress {
  kpiId: string;
  name: string;
  unit: string;
  type: KpiType;
  aggregation: KpiAggregation;
  /** Latest approved value (cumulative) or sum of approved values (incremental). */
  achieved: string;
  /** Current commitment (latest version). */
  target: string | null;
  deadline: string | null;
  /** Planned value for today, if a plan exists. */
  planned: string | null;
  /** Achieved as a percentage of this KPI's own target. Never combined across KPIs. */
  percentOfTarget: number | null;
}

export interface ReportPhoto {
  evidenceId: string;
  fileName: string;
  readUrl: string;
}

export interface ReportPreview {
  data: ReportData;
  photos: ReportPhoto[];
}

export interface ReportListItem {
  id: string;
  periodStart: string;
  periodEnd: string;
  versionNo: number;
  generatedByName: string;
  generatedAt: string;
  /** Set once the snapshot has been issued to the funder. */
  issue?: { issuedAt: string; issuedByName: string } | null;
}

export interface ReportDetail extends ReportListItem, ReportPreview {}

export interface PartnerListItem {
  id: string;
  kind: PartnerKind;
  name: string;
  contactName: string | null;
  contactEmail: string | null;
  grantCount: number;
  projectCount: number;
}

export interface GrantSummary {
  id: string;
  partnerId: string;
  partnerName: string;
  title: string;
  agreementRef: string | null;
  fundOrigin: FundOrigin;
  restriction: string | null;
  onBehalfOf: string | null;
  unitCost: string | null;
  unitLabel: string | null;
  /** Expense categories this money may be spent on; empty means any. */
  allowedCategories: string[];
  /** How many units the grant pays for (total divided by cost per unit), when it has a unit cost. */
  unitsFunded: string | null;
  currency: string;
  totalAmount: string;
  allocated: string;
  remaining: string;
  startDate: string;
  endDate: string | null;
}

/** A project funded by a grant. Projects the user is not a member of are shown without a name. */
export interface FundedProject {
  projectId: string | null;
  label: string;
}

export interface PartnerDetail extends PartnerListItem {
  grants: GrantSummary[];
  projects: FundedProject[];
}

export interface GrantDetail extends GrantSummary {
  funding: (FundedProject & { amount: string })[];
  /** Projects this user may link the grant to. */
  linkableProjects: { id: string; label: string }[];
}
