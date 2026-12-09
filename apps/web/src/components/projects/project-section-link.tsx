"use client";

import { NavigationLink } from "@/components/feedback/navigation-link";
import type { ComponentProps } from "react";

let navigationTimer: number | undefined;

/** Keep the shared layout on normal transitions and recover if the router drops a tab switch. */
export function ProjectSectionLink({ href, ...props }: Omit<ComponentProps<typeof NavigationLink>, "href" | "onNavigate"> & { href: string }) {
  function checkNavigation() {
    window.clearTimeout(navigationTimer);
    const from = new URL(window.location.href);
    const to = new URL(href, from);
    if (from.pathname !== to.pathname || from.search === to.search) return;

    navigationTimer = window.setTimeout(() => {
      const here = new URL(window.location.href);
      if (here.pathname !== to.pathname || (here.search !== from.search && here.search !== to.search)) return;
      const expected = to.searchParams.get("tab") ?? "overview";
      const rendered = document.querySelector<HTMLElement>("[data-project-section]")?.dataset.projectSection;
      if (rendered !== expected) window.location.assign(to.href);
    }, 1000);
  }

  return <NavigationLink {...props} href={href} onNavigate={checkNavigation} />;
}
