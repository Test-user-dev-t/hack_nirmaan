import type { ReactNode } from "react";
import type { AuthenticatedUser } from "@nirman/shared";
import { NotificationsProvider } from "@/components/shell/notifications";
import { AppMain } from "./app-main";
import { AppTopbar } from "./app-topbar";
import { Sidebar } from "./sidebar";

/** The signed-in frame: sidebar navigation and a content column. */
export function AppShell({ user, children }: {
  user: AuthenticatedUser;
  children: ReactNode;
}) {
  return (
    <NotificationsProvider>
      <div className="min-h-screen">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:shadow-lg">
          Skip to content
        </a>
        <Sidebar user={user} />
        <div className="lg:pl-64 print:pl-0">
          <AppTopbar user={user} />
          <AppMain>{children}</AppMain>
        </div>
      </div>
    </NotificationsProvider>
  );
}
