import type { Role } from "@nirman/shared";

export interface NavItem {
  href: string;
  label: string;
  icon: "accounts" | "accountRequest" | "requests" | "audit" | "dashboard" | "projects" |
    "reviews" | "reports" | "tasks" | "calendar" | "progress" | "portal" | "submit" | "alerts";
}

const NAV_ITEMS = {
  admin: [
    { href: "/admin/accounts", label: "Accounts", icon: "accounts" },
    { href: "/admin", label: "Overview", icon: "dashboard" },
    { href: "/admin/account-requests", label: "Account requests", icon: "accountRequest" },
    { href: "/admin/requests", label: "Change requests", icon: "requests" },
    { href: "/admin/audit", label: "Audit", icon: "audit" },
  ],
  partnership: [
    { href: "/dashboard", label: "Overview", icon: "dashboard" },
    { href: "/projects", label: "Projects", icon: "projects" },
    { href: "/reviews", label: "Review queue", icon: "reviews" },
    { href: "/requests", label: "Requests", icon: "requests" },
    { href: "/report-calendar", label: "Report calendar", icon: "reports" },
    { href: "/tasks", label: "Tasks", icon: "tasks" },
    { href: "/calendar", label: "Calendar", icon: "calendar" },
  ],
  ops: [
    { href: "/tasks", label: "Tasks", icon: "tasks" },
    { href: "/progress", label: "Progress", icon: "progress" },
    { href: "/field-requests", label: "Field staff requests", icon: "accountRequest" },
    { href: "/calendar", label: "Calendar", icon: "calendar" },
  ],
  field: [{ href: "/field", label: "My tasks", icon: "tasks" }],
  donor: [{ href: "/donor", label: "Portal", icon: "portal" }],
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
    const matches = pathname === item.href || pathname.startsWith(`${item.href}/`);
    return matches && (!active || item.href.length > active.href.length) ? item : active;
  }, undefined);
}
