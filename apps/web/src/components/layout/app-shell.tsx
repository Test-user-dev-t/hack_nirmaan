import type { ReactNode } from "react";
import type { AuthenticatedUser } from "@nirman/shared";
import { cn } from "@/lib/utils";
import { Sidebar } from "./sidebar";

const WIDTHS = { narrow: "max-w-3xl", default: "max-w-6xl", wide: "max-w-7xl" } as const;

/** The signed-in frame: sidebar navigation and a content column. Every app page uses it. */
export function AppShell({
  user,
  children,
  width = "default",
}: {
  user: AuthenticatedUser;
  children: ReactNode;
  width?: keyof typeof WIDTHS;
}) {
  return (
    <div className="min-h-screen">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:shadow-lg">
        Skip to content
      </a>
      <Sidebar user={user} />
      <div className="lg:pl-64 print:pl-0">
        <main id="main" className={cn("mx-auto space-y-6 px-4 py-6 sm:px-6 lg:px-10 lg:py-8", WIDTHS[width])}>
          {children}
        </main>
      </div>
    </div>
  );
}
