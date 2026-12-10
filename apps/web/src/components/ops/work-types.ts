import type { ProjectHealth, SubmissionState } from "@nirman/shared";

interface Deadline {
  id: string;
  title: string;
  due: string;
}

interface WorkUpdate {
  id: string;
  submittedAt: string;
  periodStart: string;
  periodEnd: string;
  site: string | null;
  state: SubmissionState;
  approvedAt: string | null;
  replaced: boolean;
}

export interface OperationsProject {
  projectId: string;
  projectCode: string;
  projectName: string;
  blockers: { id: string; body: string; raisedAt: string; site: string | null; author: string; fromField: boolean }[];
  overdueMilestones: Deadline[];
  overdueActivities: (Deadline & { site: string | null })[];
  missingSites: { id: string; name: string }[];
  unassignedSites: { id: string; name: string }[];
  queriedExpenses: { id: string; title: string; date: string; note: string | null }[];
  corrections: WorkUpdate[];
}

export interface ProjectWork extends OperationsProject {
  health: ProjectHealth;
  healthReason: string | null;
  nextMilestone: Deadline | null;
  completedMilestones: string[];
  firstChecks: number;
  finalReviews: number;
  recentUpdates: WorkUpdate[];
}
