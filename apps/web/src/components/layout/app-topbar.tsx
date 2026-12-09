"use client";

import { usePathname, useRouter } from "next/navigation";
import { RefreshCw, Search } from "lucide-react";
import { useEffect } from "react";
import type { AuthenticatedUser } from "@nirman/shared";
import { Avatar } from "@/components/ui/avatar";
import { activeNavItem, navigationForRole } from "@/lib/navigation";
import { ROLE_NAMES } from "./nav-items";
import { openCommandPalette } from "./command-palette";
import { NotificationBell } from "@/components/shell/notifications";

const PAGE_TITLES: Array<[string, string]> = [
  ["/dashboard", "Dashboard"],
  ["/projects/new", "Create project"],
  ["/projects", "Project portfolio"],
  ["/reviews", "Progress review"],
  ["/partners", "CSR partnerships"],
];

function titleForPath(pathname: string): string {
  const exact = PAGE_TITLES.find(([path]) => pathname === path);
  if (exact) return exact[1];
  if (/^\/projects\/[^/]+\/submissions\//.test(pathname)) return "Progress update";
  if (/^\/projects\/[^/]+\/reports\//.test(pathname)) return "Donor report";
  if (/^\/projects\//.test(pathname)) return "Project workspace";
  if (/^\/grants\//.test(pathname)) return "Grant details";
  if (/^\/partners\//.test(pathname)) return "Partner details";
  return "ImpactHub";
}

export function AppTopbar({ user }: { user: AuthenticatedUser }) {
  const pathname = usePathname();
  const router = useRouter();
  const navItem = activeNavItem(navigationForRole(user.role), pathname);
  const title = pathname === "/notifications" ? "Notifications"
    : navItem && !pathname.startsWith("/projects/") ? navItem.label : titleForPath(pathname);
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [router]);
  return (
    <header className="sticky top-0 z-20 hidden h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white px-6 lg:flex print:hidden">
      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
        <span className="shrink-0 text-slate-500">Nirmaan ImpactHub</span>
        <span className="text-slate-500" aria-hidden="true">/</span>
        <span className="truncate font-medium text-slate-900" aria-current="page">{title}</span>
      </nav>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={openCommandPalette}
          className="inline-flex h-9 w-64 items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 text-sm text-slate-500 hover:border-slate-300 hover:bg-white"
        >
          <Search className="h-4 w-4" aria-hidden="true" />
          <span className="flex-1 text-left">Search ImpactHub</span>
          <kbd className="rounded border border-slate-200 bg-white px-1.5 text-[10px]">Ctrl K</kbd>
          <span className="sr-only">(Ctrl+K)</span>
        </button>
        <span className="hidden items-center gap-1 text-[11px] text-slate-500 xl:inline-flex" title="Project data refreshes every 30 seconds">
          <RefreshCw className="h-3 w-3" aria-hidden="true" />
          Live · 30 sec
        </span>
        <NotificationBell />
        <div className="flex items-center gap-2 border-l border-slate-200 pl-3">
          <Avatar name={user.name} />
          <div className="max-w-40">
            <p className="truncate text-sm font-medium text-slate-900">{user.name}</p>
            <p className="truncate text-xs text-slate-500">{ROLE_NAMES[user.role]}</p>
          </div>
        </div>
      </div>
    </header>
  );
}
