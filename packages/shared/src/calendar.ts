import { z } from "zod";
import { dateField } from "./projects";

export const calendarQuerySchema = z.object({
  from: dateField("From date"),
  to: dateField("To date"),
}).refine(({ from, to }) => to >= from, {
  path: ["to"],
  message: "To date must be on or after the from date.",
});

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
