export type CalendarKind = "REPORT_DUE" | "INSTALMENT" | "MILESTONE" | "TASK" | "ACTIVITY";

export interface CalendarItem {
  id: string;
  date: string;
  kind: CalendarKind;
  title: string;
  projectId: string;
  projectName: string;
  status: string;
  href: string;
}
