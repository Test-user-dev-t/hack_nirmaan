import type { Role } from "@nirman/shared";

export interface NavItem {
  href: string;
  label: string;
  icon: "dashboard" | "projects" | "reviews" | "partners";
  roles?: readonly Role[];
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: "dashboard" },
  { href: "/projects", label: "Projects", icon: "projects" },
  { href: "/reviews", label: "Review queue", icon: "reviews", roles: ["admin", "partnership"] },
  { href: "/partners", label: "Partners", icon: "partners", roles: ["admin", "partnership"] },
];

export const ROLE_NAMES: Record<Role, string> = {
  admin: "Admin",
  partnership: "Partnership",
  ops: "Field operations",
  program_lead: "Programme lead",
  finance: "Finance officer",
  field: "Field coordinator",
  donor: "Funder contact",
};
