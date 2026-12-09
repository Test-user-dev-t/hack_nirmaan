import { describe, expect, it } from "vitest";
import type { Role } from "@nirman/shared";
import { activeNavItem, FIELD_TABS, homeForRole, navigationForRole } from "./navigation";

const expected: Record<Role, string[]> = {
  admin: [
    "Accounts /admin/accounts", "Account requests /admin/account-requests",
    "Change requests /requests", "Audit /admin/audit",
    "Escalations /admin/escalations", "Oversight flags /admin/oversight", "Teams and job titles /admin/teams", "Pipeline /pipeline",
    "Dashboard /dashboard", "Portfolio health /portfolio", "Projects /projects", "Reports status /reports", "Review history /reviews/history", "Partners /partners",
  ],
  partnership: [
    "Overview /dashboard", "Portfolio health /portfolio", "Pipeline /pipeline", "Projects /projects", "Reports status /reports", "Review queue /reviews", "Change requests /requests",
    "Partners /partners", "Tasks /tasks", "Calendar /calendar",
  ],
  ops: ["Tasks /tasks", "Progress /progress", "Dashboard /dashboard", "Portfolio health /portfolio", "Feasibility inbox /feasibility", "Field staff requests /field-requests", "Change requests /requests", "Projects /projects", "Reports status /reports", "Calendar /calendar"],
  field: ["My tasks /field"],
  donor: ["Funded projects /portal", "Issued reports /portal/reports"],
};

describe("workspace navigation", () => {
  it.each(Object.entries(expected))("shows the requested %s items in order", (role, links) => {
    const items = navigationForRole(role as Role);
    expect(items.map(({ href, label }) => `${label} ${href}`)).toEqual(links);
    expect(homeForRole(role as Role)).toBe(links[0]?.split(" ").at(-1));
  });

  it("selects Projects on a project detail page and respects route segments", () => {
    const items = navigationForRole("partnership");
    expect(activeNavItem(items, "/projects/example")?.label).toBe("Projects");
    expect(activeNavItem(items, "/projects-archive")).toBeUndefined();
  });

  it("highlights the workflow that leads to an opportunity", () => {
    expect(activeNavItem(navigationForRole("partnership"), "/opportunities/example")?.label).toBe("Pipeline");
    expect(activeNavItem(navigationForRole("admin"), "/opportunities/example")?.label).toBe("Pipeline");
    expect(activeNavItem(navigationForRole("ops"), "/opportunities/example")?.label).toBe("Feasibility inbox");
  });

  it("uses the most specific field tab for each page", () => {
    expect(FIELD_TABS.map(({ href, label }) => `${label} ${href}`)).toEqual([
      "Tasks /field", "Submit /field/submit", "Alerts /field/alerts",
    ]);
    expect(activeNavItem(FIELD_TABS, "/field/activity/example")?.label).toBe("Tasks");
    expect(activeNavItem(FIELD_TABS, "/field/submit")?.label).toBe("Submit");
    expect(activeNavItem(FIELD_TABS, "/field/alerts")?.label).toBe("Alerts");
  });
});
