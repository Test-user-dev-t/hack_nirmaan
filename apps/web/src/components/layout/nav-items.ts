import {
  CHECKER_ROLES,
  ESCALATED_CHECKER_ROLES,
  EXPENSE_CHECK_ROLES,
  REVIEWER_ROLES,
  ROLES,
  type Role,
} from "@nirman/shared";

export type NavIconKey =
  | "dashboard"
  | "inbox"
  | "ops"
  | "projects"
  | "reviews"
  | "calendar"
  | "partners"
  | "programs"
  | "admin"
  | "field"
  | "portal";

export const NAV_GROUPS = [
  { id: "work", label: "My work" },
  { id: "projects", label: "Projects" },
  { id: "funders", label: "Funders" },
  { id: "admin", label: "Administration" },
  { id: "external", label: "Workspace" },
] as const;

export interface WorkCounts {
  reviews: number | null;
  checks: number | null;
  expenses: number | null;
}

export interface NavItem {
  href: string;
  label: string;
  shortLabel?: string;
  icon: NavIconKey;
  roles: readonly Role[];
  group: (typeof NAV_GROUPS)[number]["id"];
  count?: keyof WorkCounts;
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", shortLabel: "Home", icon: "dashboard", roles: ROLES, group: "work" },
  { href: "/reviews", label: "Review queue", shortLabel: "Reviews", icon: "reviews", roles: REVIEWER_ROLES, group: "work", count: "reviews" },
  { href: "/reviews?view=checks", label: "Field first checks", icon: "ops", roles: ["admin", ...ESCALATED_CHECKER_ROLES], group: "work", count: "checks" },
  { href: "/reviews?view=expenses", label: "Expense bill checks", icon: "reviews", roles: EXPENSE_CHECK_ROLES, group: "work", count: "expenses" },
  { href: "/inbox", label: "Action inbox", icon: "inbox", roles: ROLES, group: "work" },
  { href: "/calendar", label: "Calendar", icon: "calendar", roles: ROLES, group: "work" },
  { href: "/projects", label: "Projects", icon: "projects", roles: ROLES, group: "projects" },
  { href: "/ops", label: "Operations", icon: "ops", roles: ROLES, group: "projects" },
  { href: "/programs", label: "Programmes", icon: "programs", roles: REVIEWER_ROLES, group: "projects" },
  { href: "/partners", label: "Partners", icon: "partners", roles: REVIEWER_ROLES, group: "funders" },
  { href: "/admin", label: "Administration", icon: "admin", roles: ["admin"], group: "admin" },
  { href: "/field", label: "My site", icon: "field", roles: ["field"], group: "external" },
  { href: "/portal", label: "Funder portal", icon: "portal", roles: ["donor"], group: "external" },
];

export function visibleNavItems(role: Role): NavItem[] {
  return NAV_ITEMS.filter((item) => item.roles.includes(role)).map((item) =>
    item.href === "/ops" && role !== "admin" && CHECKER_ROLES.includes(role)
      ? { ...item, count: "checks" }
      : item
  );
}

export function navItemIsActive(item: NavItem, pathname: string, view: string | null): boolean {
  if (pathname === "/reviews") {
    const queue = view === "checks" || view === "expenses" ? `/reviews?view=${view}` : "/reviews";
    return item.href === queue;
  }
  if (item.href === "/partners" && pathname.startsWith("/grants/")) return true;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export const ROLE_NAMES: Record<Role, string> = {
  admin: "System Admin",
  partnership: "Partnership Manager",
  ops: "Operations Manager",
  field: "Field coordinator",
  donor: "Funder contact",
};
