import type { ReactNode } from "react";
import type { AuthenticatedUser } from "@nirman/shared";
import { CommandPalette } from "./command-palette";
import { MobileMenu } from "./sidebar";
import { AppMain } from "./app-main";
import { MobileNav, Sidebar, TopBar } from "@/components/shell/nav";
import { NotificationsProvider } from "@/components/shell/notifications";
import { OfflineBanner } from "@/components/shell/offline-banner";

/** The signed-in frame: sidebar on desktop, top bar, bottom bar on phones, and the content column. */
export function AppShell({ user, children }: { user: AuthenticatedUser; children: ReactNode }) {
  return (
    <NotificationsProvider>
      <div className="min-h-screen">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[80] focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:shadow-lg"
        >
          Skip to content
        </a>
        <OfflineBanner />
        <Sidebar user={user} />
        <MobileMenu user={user} />
        <div className="lg:pl-[248px] print:pl-0">
          <div className="sticky top-0 z-20 hidden lg:block print:hidden"><TopBar user={user} /></div>
          <AppMain>{children}</AppMain>
        </div>
        <MobileNav user={user} />
        <CommandPalette user={user} />
      </div>
    </NotificationsProvider>
  );
}
