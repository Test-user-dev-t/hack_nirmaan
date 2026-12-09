import {
  Activity, Bell, CalendarDays, CalendarRange, ClipboardCheck, ClipboardList,
  FileClock, FolderOpen, LayoutDashboard, ListTodo, PanelsTopLeft, Upload, UserPlus, Users,
} from "lucide-react";

export const NAV_ICONS = {
  accounts: Users,
  accountRequest: UserPlus,
  requests: ClipboardList,
  audit: FileClock,
  dashboard: LayoutDashboard,
  projects: FolderOpen,
  reviews: ClipboardCheck,
  reports: CalendarRange,
  tasks: ListTodo,
  calendar: CalendarDays,
  progress: Activity,
  portal: PanelsTopLeft,
  submit: Upload,
  alerts: Bell,
};
