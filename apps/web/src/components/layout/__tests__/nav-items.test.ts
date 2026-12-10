import { describe, expect, it } from "vitest";
import { navItemIsActive, visibleNavItems } from "../nav-items";

describe("workflow navigation", () => {
  it("keeps final review and bill checks out of the operations menu", () => {
    const items = visibleNavItems("ops");
    expect(items.filter((item) => item.count).map(({ href, count }) => [href, count])).toEqual([["/ops", "checks"]]);
    expect(items.some(({ href }) => href.startsWith("/reviews") || href === "/admin")).toBe(false);
    expect(visibleNavItems("partnership").some(({ href }) => href === "/admin")).toBe(false);
    expect(visibleNavItems("admin").some(({ href }) => href === "/admin")).toBe(true);
  });

  it("marks only the selected queue, and keeps project and grant subpages in their parent section", () => {
    const items = visibleNavItems("partnership");
    const active = (path: string, view: string | null = null) =>
      items.filter((item) => navItemIsActive(item, path, view)).map(({ href }) => href);

    expect(active("/reviews", "expenses")).toEqual(["/reviews?view=expenses"]);
    expect(active("/reviews", "checks")).toEqual(["/reviews?view=checks"]);
    expect(active("/reviews", "unexpected")).toEqual(["/reviews"]);
    expect(active("/projects/project-id")).toEqual(["/projects"]);
    expect(active("/grants/grant-id")).toEqual(["/partners"]);
  });
});
