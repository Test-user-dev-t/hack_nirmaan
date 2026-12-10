import type { ReactNode } from "react";
import type { AuthenticatedUser } from "@nirman/shared";
import { CommandPalette } from "./command-palette";
import { AppMain } from "./app-main";
import { ShellFrame } from "@/components/shell/nav";
import { NotificationsProvider } from "@/components/shell/notifications";
import { OfflineBanner } from "@/components/shell/offline-banner";

/** The signed-in frame: sidebar on desktop (full or icons only), top bar, bottom bar on phones. */
export function AppShell({ user, sidebarCollapsed, children }: { user: AuthenticatedUser; sidebarCollapsed: boolean; children: ReactNode }) {
  return (
    <NotificationsProvider>
      <div className="min-h-screen min-w-0 overflow-x-clip">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[80] focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:shadow-lg"
        >
          Skip to content
        </a>
        <OfflineBanner />
        <ShellFrame user={user} initialCollapsed={sidebarCollapsed}>
          <AppMain>{children}</AppMain>
        </ShellFrame>
        <CommandPalette user={user} />
      </div>
    </NotificationsProvider>
  );
}
