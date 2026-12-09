import type { Role } from "@nirman/shared";

export interface NavItem {
  href: string;
  label: string;
  activePrefix?: string;
  icon: "accounts" | "accountRequest" | "requests" | "audit" | "dashboard" | "projects" |
    "reviews" | "partners" | "reports" | "tasks" | "calendar" | "progress" | "portal" | "submit" | "alerts";
}

const NAV_ITEMS = {
  admin: [
    { href: "/admin/accounts", label: "Accounts", icon: "accounts" },
    { href: "/admin/account-requests", label: "Account requests", icon: "accountRequest" },
    { href: "/requests", label: "Change requests", icon: "requests" },
    { href: "/admin/audit", label: "Audit", icon: "audit" },
    { href: "/admin/escalations", label: "Escalations", icon: "alerts" },
    { href: "/admin/oversight", label: "Oversight flags", icon: "progress" },
    { href: "/admin/teams", label: "Teams and job titles", icon: "accounts" },
    { href: "/pipeline", label: "Pipeline", icon: "projects", activePrefix: "/opportunities" },
    { href: "/dashboard", label: "Dashboard", icon: "dashboard" },
    { href: "/portfolio", label: "Portfolio health", icon: "progress" },
    { href: "/projects", label: "Projects", icon: "projects" },
    { href: "/reports", label: "Reports status", icon: "reports" },
    { href: "/reviews/history", label: "Review history", icon: "reviews" },
    { href: "/partners", label: "Partners", icon: "partners" },
  ],
  partnership: [
    { href: "/dashboard", label: "Overview", icon: "dashboard" },
    { href: "/portfolio", label: "Portfolio health", icon: "progress" },
    { href: "/pipeline", label: "Pipeline", icon: "projects", activePrefix: "/opportunities" },
    { href: "/projects", label: "Projects", icon: "projects" },
    { href: "/reports", label: "Reports status", icon: "reports" },
    { href: "/reviews", label: "Review queue", icon: "reviews" },
    { href: "/requests", label: "Change requests", icon: "requests" },
    { href: "/partners", label: "Partners", icon: "partners" },
    { href: "/tasks", label: "Tasks", icon: "tasks" },
    { href: "/calendar", label: "Calendar", icon: "calendar" },
  ],
  ops: [
    { href: "/tasks", label: "Tasks", icon: "tasks" },
    { href: "/progress", label: "Progress", icon: "progress" },
    { href: "/dashboard", label: "Dashboard", icon: "dashboard" },
    { href: "/portfolio", label: "Portfolio health", icon: "progress" },
    { href: "/feasibility", label: "Feasibility inbox", icon: "requests", activePrefix: "/opportunities" },
    { href: "/field-requests", label: "Field staff requests", icon: "accountRequest" },
    { href: "/requests", label: "Change requests", icon: "requests" },
    { href: "/projects", label: "Projects", icon: "projects" },
    { href: "/reports", label: "Reports status", icon: "reports" },
    { href: "/calendar", label: "Calendar", icon: "calendar" },
  ],
  field: [{ href: "/field", label: "My tasks", icon: "tasks" }],
  donor: [
    { href: "/portal", label: "Funded projects", icon: "portal" },
    { href: "/portal/reports", label: "Issued reports", icon: "reports" },
  ],
} as const satisfies Record<Role, readonly [NavItem, ...NavItem[]]>;

export const FIELD_TABS: readonly NavItem[] = [
  { ...NAV_ITEMS.field[0], label: "Tasks" },
  { href: "/field/submit", label: "Submit", icon: "submit" },
  { href: "/field/alerts", label: "Alerts", icon: "alerts" },
];

export function navigationForRole(role: Role): readonly NavItem[] {
  return NAV_ITEMS[role];
}

export function homeForRole(role: Role): string {
  return NAV_ITEMS[role][0].href;
}

export function activeNavItem(items: readonly NavItem[], pathname: string): NavItem | undefined {
  return items.reduce<NavItem | undefined>((active, item) => {
    const matches = [item.href, item.activePrefix].some((prefix) =>
      prefix && (pathname === prefix || pathname.startsWith(`${prefix}/`)),
    );
    return matches && (!active || item.href.length > active.href.length) ? item : active;
  }, undefined);
}
