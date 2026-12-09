import type { ReactNode } from "react";
import type { AuthenticatedUser } from "@nirman/shared";
import { AppMain } from "./app-main";
import { DisplayControls } from "./display-controls";
import { ROLE_NAMES } from "./nav-items";
import { NotificationBell } from "./notification-bell";
import { Sidebar } from "./sidebar";

/** The signed-in frame: collapsible sidebar navigation, utility top bar, and page content column. */
export function AppShell({ user, children }: {
  user: AuthenticatedUser;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:shadow-lg"
      >
        Skip to content
      </a>
      <Sidebar user={user} />
      <div className="lg:pl-64 [[data-sidebar=collapsed]_&]:lg:pl-16 lg:transition-[padding] lg:duration-200 print:pl-0">
        <div className="hidden print:!hidden h-12 border-b border-slate-200 bg-white/85 backdrop-blur-sm lg:flex lg:items-center lg:justify-between lg:px-8">
          <p className="text-xs font-medium text-slate-500">
            Nirmaan ImpactHub · <span className="text-slate-700">{ROLE_NAMES[user.role]}</span> workspace
          </p>
          <div className="flex items-center gap-2">
            <NotificationBell />
            <DisplayControls showSidebarToggle />
          </div>
        </div>
        <AppMain>{children}</AppMain>
      </div>
    </div>
  );
}
