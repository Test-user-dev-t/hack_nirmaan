import Link from "next/link";
import type { ReactNode } from "react";
import { NirmaanMark } from "@/components/brand/logo";
import { DonorNavigation, DonorSignOut } from "@/components/donor/portal-navigation";
import { ThemeToggle } from "@/components/theme/theme-toggle";

export default function DonorLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-background text-foreground lg:grid lg:grid-cols-[240px_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
      <a
        href="#donor-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-10 focus:rounded-lg focus:bg-card focus:px-4 focus:py-3"
      >
        Skip to content
      </a>
      <header className="flex min-h-14 flex-wrap items-center justify-between gap-x-3 border-b border-border bg-card px-4 sm:px-6 lg:col-start-2">
        <Link href="/donor" className="inline-flex min-h-11 items-center gap-2 rounded-lg font-semibold lg:hidden">
          <NirmaanMark />
          Nirmaan
        </Link>
        <p className="hidden text-sm font-medium text-muted-foreground lg:block">Donor portal</p>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <DonorSignOut />
        </div>
      </header>
      <aside className="border-b border-sidebar-border bg-sidebar px-4 py-1 text-sidebar-foreground sm:px-6 lg:sticky lg:top-0 lg:col-start-1 lg:row-start-1 lg:row-span-2 lg:h-dvh lg:border-r lg:border-b-0 lg:px-4 lg:py-5">
        <Link href="/donor" className="mb-6 hidden items-center gap-2.5 rounded-lg px-2 lg:flex">
          <NirmaanMark />
          <span>
            <span className="block text-[15px] font-bold leading-tight">Nirmaan</span>
            <span className="block text-xs text-muted-foreground">ImpactHub</span>
          </span>
        </Link>
        <DonorNavigation />
      </aside>
      <main id="donor-main" tabIndex={-1} className="mx-auto w-full min-w-0 max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:col-start-2 lg:row-start-2 lg:py-8">
        {children}
      </main>
    </div>
  );
}
