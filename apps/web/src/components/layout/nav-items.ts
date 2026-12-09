import {
  Activity, Bell, CalendarDays, ClipboardCheck, ClipboardList,
  FileClock, FileText, FolderKanban, Handshake, LayoutDashboard, ListTodo, PanelsTopLeft, Upload, UserPlus, Users,
} from "lucide-react";

export const NAV_ICONS = {
  accounts: Users,
  accountRequest: UserPlus,
  requests: ClipboardList,
  audit: FileClock,
  dashboard: LayoutDashboard,
  projects: FolderKanban,
  reviews: ClipboardCheck,
  partners: Handshake,
  reports: FileText,
  tasks: ListTodo,
  calendar: CalendarDays,
  progress: Activity,
  portal: PanelsTopLeft,
  submit: Upload,
  alerts: Bell,
};

export { ROLE_LABELS as ROLE_NAMES } from "@nirman/shared";
