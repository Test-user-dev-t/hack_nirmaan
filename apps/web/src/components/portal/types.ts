import type {
  DonorIndicator,
  DonorOverview,
  DonorProjectDetail,
  DonorReportItem,
  KpiType,
  PageInfo,
  ReportTable,
  ReportThread,
} from "@nirman/shared";

export type QuestionStatus = "none" | "awaiting_reply" | "reply_available";
export type PortalIndicator = DonorIndicator & { type: KpiType; percentOfTarget: number | null };
export type PortalReport = DonorReportItem & { questionStatus: QuestionStatus };
export type PortalProject = DonorProjectDetail & { indicators: PortalIndicator[] };
export type PortalOverview = DonorOverview & {
  projects: {
    id: string;
    name: string;
    location: string | null;
    lastVerifiedOn: string | null;
    indicators: PortalIndicator[];
    latestReport: PortalReport | null;
    grants: Pick<DonorOverview["grants"][number], "id" | "title" | "currency" | "amountCommitted">[];
  }[];
  reportActions: PortalReport[];
};

export type PortalReportPage = { reports: PortalReport[]; page: PageInfo };
export type PortalPhoto = { id: string; caption: string; url: string };
export type IssuedReport = {
  id: string;
  projectId: string;
  projectName: string;
  title: string;
  description: string | null;
  period: { start: string; end: string };
  issuedOn: string;
  versionNo: number;
  approvedSubmissions: number;
  summary: string | null;
  closing: string | null;
  questionStatus: QuestionStatus;
  thread: ReportThread;
  sections: (ReportTable & { note: string | null })[];
  kpiComments: Record<string, string>;
  photos: { items: PortalPhoto[]; note: string | null } | null;
};
