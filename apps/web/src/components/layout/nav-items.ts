import type { Role } from "@nirman/shared";

export type NavIconKey =
  | "dashboard"
  | "ops"
  | "escalations"
  | "reviews"
  | "projects"
  | "partners"
  | "programs"
  | "people"
  | "audit"
  | "field"
  | "portal"
  | "settings";

export interface NavItem {
  href: string;
  label: string;
  icon: NavIconKey;
  roles?: readonly Role[];
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: "dashboard", roles: ["admin", "partnership", "ops"] },
  { href: "/escalations", label: "Escalations", icon: "escalations", roles: ["admin"] },
  { href: "/ops", label: "Action centre", icon: "ops", roles: ["partnership", "ops"] },
  { href: "/reviews", label: "Review queue", icon: "reviews", roles: ["partnership"] },
  { href: "/projects", label: "Projects", icon: "projects", roles: ["admin", "partnership", "ops"] },
  { href: "/partners", label: "Funding & partners", icon: "partners", roles: ["partnership"] },
  { href: "/programs", label: "Programmes", icon: "programs", roles: ["partnership"] },
  { href: "/people", label: "People", icon: "people", roles: ["admin"] },
  { href: "/audit", label: "Activity log", icon: "audit", roles: ["admin"] },
  { href: "/field", label: "My site", icon: "field", roles: ["field"] },
  { href: "/portal", label: "Funder portal", icon: "portal", roles: ["donor"] },
];

export function homePathFor(role: Role): string {
  if (role === "field") return "/field";
  if (role === "donor") return "/portal";
  return "/dashboard";
}

export const ROLE_NAMES: Record<Role, string> = {
  admin: "Administrator",
  partnership: "Partnership manager",
  ops: "Operations manager",
  field: "Field coordinator",
  donor: "Funder contact",
};
