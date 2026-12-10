import type { CheckQueueItem, ReviewQueueItem } from "@nirman/shared";
import type { WorkCounts } from "@/components/layout/nav-items";

export interface ExpenseWork {
  id: string;
  projectId: string;
  projectName: string;
  description: string;
  category: string;
  amount: string;
  currency: string;
  spentOn: string;
  recordedByName: string;
  hasBill: boolean;
}

export interface DashboardWork {
  counts: WorkCounts;
  totals: { reports: number; sites: number };
  reviews: ReviewQueueItem[];
  checks: CheckQueueItem[];
  expenses: ExpenseWork[];
  reports: { id: string; projectId: string; projectName: string; kindLabel: string; dueOn: string }[];
  sites: { id: string; name: string; projectId: string; projectName: string }[];
  updates: { id: string; name: string }[];
}
