"use client";

import { Suspense, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { homePathFor, isStaffRole, type AuthenticatedUser } from "@nirman/shared";
import { NirmaanLogo } from "@/components/brand/logo";
import { Avatar } from "@/components/ui/avatar";
import { apiGet } from "@/lib/api-client";
import { AppMain } from "./app-main";
import { CommandPalette, openCommandPalette } from "./command-palette";
import { DisplayControls } from "./display-controls";
import { ROLE_NAMES, type WorkCounts } from "./nav-items";
import { NotificationBell } from "./notification-bell";
import { Sidebar } from "./sidebar";

function WorkflowNavigation({ user }: { user: AuthenticatedUser }) {
  const [counts, setCounts] = useState<WorkCounts | null>(null);
  const pathname = usePathname();
  const query = useSearchParams().toString();

  useEffect(() => {
    if (!isStaffRole(user.role)) return;
    let current = true;
    function refresh() {
      apiGet<{ counts: WorkCounts }>("/api/dashboard/work?countsOnly=true")
        .then((data) => { if (current) setCounts(data.counts); })
        .catch(() => { if (current) setCounts(null); });
    }
    refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("nirmaan:work-updated", refresh);
    const poll = window.setInterval(() => { if (!document.hidden) refresh(); }, 60_000);
    return () => {
      current = false;
      window.clearInterval(poll);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("nirmaan:work-updated", refresh);
    };
  }, [user.id, user.role, pathname, query]);

  return <Sidebar user={user} counts={counts} />;
}

export function AppShell({ user, children }: { user: AuthenticatedUser; children: ReactNode }) {
  return (
    <div className="workspace-shell min-h-screen">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:shadow-lg">
        Skip to content
      </a>
      <Suspense>
        <WorkflowNavigation user={user} />
      </Suspense>
      <div className="lg:pl-64 [[data-sidebar=collapsed]_&]:lg:pl-16 lg:transition-[padding] lg:duration-200 print:pl-0">
        <header className="sticky top-0 z-30 flex min-h-14 items-center gap-2 border-b border-slate-200 bg-white px-3 sm:px-6 lg:static lg:px-8 print:hidden">
          <Link href={homePathFor(user.role)} aria-label="Nirmaan ImpactHub home" className="grid size-11 shrink-0 place-items-center rounded-lg lg:hidden">
            <NirmaanLogo compact />
          </Link>
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span className="hidden sm:inline-block"><Avatar name={user.name} /></span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900" title={user.name}>{user.name}</p>
              <p data-testid="user-role-badge" className="text-xs font-medium text-slate-600 sm:inline">{ROLE_NAMES[user.role]}</p>
              <span className="hidden text-xs text-slate-600 sm:inline" aria-hidden="true"> · </span>
              <p className="hidden text-xs text-slate-600 sm:inline">{user.email}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button type="button" onClick={openCommandPalette} className="inline-flex size-10 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 lg:w-auto lg:px-3">
              <Search className="size-4" aria-hidden="true" />
              <span className="sr-only lg:not-sr-only lg:text-sm">Search</span>
              <kbd className="hidden text-xs text-slate-500 lg:inline" aria-hidden="true">Ctrl K</kbd>
            </button>
            <NotificationBell />
            <DisplayControls showSidebarToggle />
          </div>
        </header>
        <CommandPalette user={user} />
        <AppMain>{children}</AppMain>
      </div>
    </div>
  );
}
