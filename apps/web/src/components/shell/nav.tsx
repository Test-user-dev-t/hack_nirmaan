"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ClipboardCheck, FolderKanban, Handshake, LayoutDashboard, Search } from "lucide-react";
import { hasRole, type AuthenticatedUser } from "@nirman/shared";
import { cn } from "@/lib/utils";
import { NirmaanLogo } from "@/components/brand/logo";
import { NAV_ITEMS, type NavItem } from "@/components/layout/nav-items";
import { openCommandPalette } from "@/components/layout/command-palette";
import { NotificationBell } from "./notifications";
import { UserMenu } from "./user-menu";
import { ThemeSwitch } from "@/components/theme/theme-toggle";

const ICONS = { dashboard: LayoutDashboard, projects: FolderKanban, reviews: ClipboardCheck, partners: Handshake };

function itemsFor(user: AuthenticatedUser): NavItem[] {
  return NAV_ITEMS.filter((item) => !item.roles || hasRole(user, item.roles));
}

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** The desktop rail: brand, search, the main places, and the account menu. */
export function Sidebar({ user }: { user: AuthenticatedUser }) {
  const pathname = usePathname();
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] flex-col border-r border-line bg-surface lg:flex print:hidden" aria-label="Main">
      <div className="flex h-16 items-center px-5">
        <Link href="/dashboard" className="rounded-lg" aria-label="Nirmaan ImpactHub, go to dashboard">
          <NirmaanLogo tone="auto" />
        </Link>
      </div>
      <div className="px-3 pb-2">
        <button
          type="button"
          onClick={openCommandPalette}
          className="flex h-10 w-full items-center gap-3 rounded-lg border border-line bg-surface-2/60 px-3 text-sm text-ink-3 transition-colors hover:border-line-strong hover:text-ink-2"
        >
          <Search className="h-4 w-4" aria-hidden="true" />
          <span className="flex-1 text-left">Search</span>
          <kbd className="rounded border border-line-strong bg-surface px-1.5 font-sans text-[10px] font-medium text-ink-3" aria-hidden="true">Ctrl K</kbd>
          <span className="sr-only">(Ctrl+K)</span>
        </button>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 py-2" aria-label="Main">
        <ul className="space-y-0.5">
          {itemsFor(user).map((item) => {
            const Icon = ICONS[item.icon];
            const active = isActive(pathname, item.href);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors",
                    active ? "bg-brand-soft text-brand-ink" : "text-ink-2 hover:bg-surface-2 hover:text-ink"
                  )}
                >
                  {active ? <span className="absolute inset-y-2 left-0 w-[3px] rounded-r-full bg-brand" aria-hidden="true" /> : null}
                  <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="border-t border-line p-3">
        <UserMenu user={user} variant="sidebar" />
      </div>
    </aside>
  );
}

/** The bar across the top: search and theme on desktop; brand, search, bell and account on phones. */
export function TopBar({ user }: { user: AuthenticatedUser }) {
  return (
    <div className="sticky top-0 z-20 border-b border-line bg-canvas/85 backdrop-blur supports-[backdrop-filter]:bg-canvas/70 print:hidden">
      <div className="flex h-14 items-center gap-2 px-4 sm:px-6 lg:h-16 lg:px-10">
        <Link href="/dashboard" className="rounded-lg lg:hidden" aria-label="Nirmaan ImpactHub, go to dashboard">
          <NirmaanLogo tone="auto" />
        </Link>
        <div className="flex-1" />
        <button
          type="button"
          onClick={openCommandPalette}
          className="flex h-10 w-10 items-center justify-center rounded-full text-ink-2 hover:bg-surface-2 hover:text-ink lg:hidden"
          aria-label="Search"
        >
          <Search className="h-5 w-5" aria-hidden="true" />
        </button>
        <ThemeSwitch size="sm" className="hidden lg:inline-flex" />
        <NotificationBell />
        <div className="lg:hidden">
          <UserMenu user={user} variant="compact" />
        </div>
      </div>
    </div>
  );
}

/** Phone navigation along the bottom, within thumb reach, clear of the home bar. */
export function MobileNav({ user }: { user: AuthenticatedUser }) {
  const pathname = usePathname();
  const items = itemsFor(user);
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur pb-safe lg:hidden print:hidden" aria-label="Main">
      <ul className="mx-auto flex max-w-lg">
        {items.map((item) => {
          const Icon = ICONS[item.icon];
          const active = isActive(pathname, item.href);
          return (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors",
                  active ? "text-brand-ink" : "text-ink-3 hover:text-ink"
                )}
              >
                <span className={cn("flex h-7 w-12 items-center justify-center rounded-full transition-colors", active && "bg-brand-soft")}>
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="max-w-full truncate px-1">{item.label.replace("Review queue", "Reviews")}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
