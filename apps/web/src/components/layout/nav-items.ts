import type { Role } from "@nirman/shared";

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

export interface NavItem {
  href: string;
  label: string;
  icon: NavIconKey;
  roles: readonly Role[];
  group: "work" | "funders" | "admin" | "external";
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: "dashboard", roles: ["admin", "partnership", "ops"], group: "work" },
  { href: "/inbox", label: "Action inbox", icon: "inbox", roles: ["admin", "partnership", "ops"], group: "work" },
  { href: "/ops", label: "Operations", icon: "ops", roles: ["admin", "partnership", "ops"], group: "work" },
  { href: "/projects", label: "Projects", icon: "projects", roles: ["admin", "partnership", "ops"], group: "work" },
  { href: "/reviews", label: "Review queue", icon: "reviews", roles: ["admin", "partnership"], group: "work" },
  { href: "/calendar", label: "Calendar", icon: "calendar", roles: ["admin", "partnership", "ops"], group: "work" },
  { href: "/partners", label: "Partners", icon: "partners", roles: ["admin", "partnership"], group: "funders" },
  { href: "/programs", label: "Programmes", icon: "programs", roles: ["admin", "partnership"], group: "funders" },
  { href: "/admin", label: "Administration", icon: "admin", roles: ["admin"], group: "admin" },
  { href: "/field", label: "My site", icon: "field", roles: ["field"], group: "external" },
  { href: "/portal", label: "Funder portal", icon: "portal", roles: ["donor"], group: "external" },
];

export const ROLE_NAMES: Record<Role, string> = {
  admin: "System Admin",
  partnership: "Partnership",
  ops: "Operations",
  field: "Field coordinator",
  donor: "Funder contact",
};
