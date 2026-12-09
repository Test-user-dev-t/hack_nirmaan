import Link from "next/link";
import type { ReactNode } from "react";
import { NirmaanMark } from "@/components/brand/logo";
import { DonorNavigation, DonorSignOut } from "@/components/donor/portal-navigation";

export default function DonorLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-[#faf9f6] text-[#1a1d1b] lg:grid lg:grid-cols-[240px_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
      <a
        href="#donor-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-10 focus:rounded-lg focus:bg-white focus:px-4 focus:py-3"
      >
        Skip to content
      </a>
      <header className="flex min-h-14 flex-wrap items-center justify-between gap-x-3 border-b border-[#d5d3c9] bg-white px-4 sm:px-6 lg:col-start-2">
        <Link href="/donor" className="inline-flex min-h-11 items-center gap-2 rounded-lg font-semibold lg:hidden">
          <NirmaanMark />
          Nirmaan
        </Link>
        <p className="hidden text-sm font-medium text-[#4a524d] lg:block">Donor portal</p>
        <DonorSignOut />
      </header>
      <aside aria-label="Donor sidebar" className="border-b border-[#d5d3c9] bg-white px-4 py-1 sm:px-6 lg:sticky lg:top-0 lg:col-start-1 lg:row-start-1 lg:row-span-2 lg:h-dvh lg:border-r lg:border-b-0 lg:px-4 lg:py-5">
        <Link href="/donor" className="mb-6 hidden items-center gap-2.5 rounded-lg px-2 lg:flex">
          <NirmaanMark />
          <span>
            <span className="block text-[15px] font-bold leading-tight">Nirmaan</span>
            <span className="block text-xs text-[#4a524d]">ImpactHub</span>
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
