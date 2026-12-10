"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ClipboardCheck,
  FolderKanban,
  Handshake,
  History,
  Inbox,
  LayoutDashboard,
  LayoutGrid,
  MapPin,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  ShieldCheck,
  Users,
} from "lucide-react";
import { REVIEWER_ROLES, hasRole, type AuthenticatedUser } from "@nirman/shared";
import { cn } from "@/lib/utils";
import { apiGet } from "@/lib/api-client";
import { NirmaanLogo, NirmaanMark } from "@/components/brand/logo";
import { NAV_ITEMS, homePathFor, type NavIconKey, type NavItem } from "@/components/layout/nav-items";
import { openCommandPalette } from "@/components/layout/command-palette";
import { ThemeSwitch } from "@/components/theme/theme-toggle";
import { NotificationBell } from "./notifications";
import { UserMenu } from "./user-menu";

const ICONS: Record<NavIconKey, typeof LayoutDashboard> = {
  dashboard: LayoutDashboard,
  ops: Inbox,
  reviews: ClipboardCheck,
  projects: FolderKanban,
  partners: Handshake,
  programs: LayoutGrid,
  people: Users,
  audit: History,
  field: MapPin,
  portal: ShieldCheck,
  settings: Settings,
};
const COOKIE = "nirmaan-sidebar";

function itemsFor(user: AuthenticatedUser): NavItem[] {
  return NAV_ITEMS.filter((item) => !item.roles || hasRole(user, item.roles));
}

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** How many updates wait for review, for the badge in the menu. Refreshed every minute and on focus. */
function useReviewCount(enabled: boolean): number {
  const [count, setCount] = useState(0);
  const refresh = useCallback(() => {
    if (!enabled) return;
    apiGet<{ queue: unknown[] }>("/api/reviews/queue")
      .then((data) => setCount(data.queue.length))
      .catch(() => {});
  }, [enabled]);
  useEffect(() => {
    refresh();
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [refresh]);
  return count;
}

/** A label that appears beside an icon in the narrow sidebar, on hover and on keyboard focus. */
function RailTip({ children }: { children: ReactNode }) {
  return (
    <span
      className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-xs font-medium text-canvas opacity-0 shadow-md transition-opacity duration-100 group-hover:opacity-100 group-focus-visible:opacity-100"
      aria-hidden="true"
    >
      {children}
    </span>
  );
}

/**
 * The signed-in frame. The sidebar can shrink to icons (button, or the [ key); the choice is kept
 * in a cookie so the page is drawn the right width from the first paint.
 */
export function ShellFrame({ user, initialCollapsed, children }: { user: AuthenticatedUser; initialCollapsed: boolean; children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(initialCollapsed);

  const toggle = useCallback(() => {
    setCollapsed((current) => {
      const next = !current;
      document.cookie = `${COOKIE}=${next ? "collapsed" : "expanded"}; path=/; max-age=31536000; samesite=lax`;
      return next;
    });
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "[" || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
      event.preventDefault();
      toggle();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);

  return (
    <>
      <Sidebar user={user} collapsed={collapsed} onToggle={toggle} />
      <div className={cn("transition-[padding] duration-200 ease-out print:pl-0", collapsed ? "lg:pl-[72px]" : "lg:pl-[256px]")}>
        <TopBar user={user} />
        {children}
      </div>
      <MobileNav user={user} />
    </>
  );
}

function Sidebar({ user, collapsed, onToggle }: { user: AuthenticatedUser; collapsed: boolean; onToggle: () => void }) {
  const pathname = usePathname();
  const reviews = useReviewCount(hasRole(user, REVIEWER_ROLES));
  const toggleLabel = collapsed ? "Expand sidebar" : "Collapse sidebar";
  return (
    <aside
      className={cn(
        "fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-line bg-sidebar transition-[width] duration-200 ease-out lg:flex print:hidden",
        collapsed ? "w-[72px]" : "w-[256px]"
      )}
      aria-label="Main"
    >
      <div className={cn("flex h-16 shrink-0 items-center", collapsed ? "justify-center px-2" : "justify-between pl-5 pr-3")}>
        <Link href={homePathFor(user.role)} className="rounded-lg" aria-label="Nirmaan CSR workspace, go to home">
          {collapsed ? <NirmaanMark /> : <NirmaanLogo tone="auto" />}
        </Link>
        {!collapsed ? (
          <button
            type="button"
            onClick={onToggle}
            aria-label={toggleLabel}
            aria-expanded="true"
            title={`${toggleLabel} ( [ )`}
            className="flex h-8 w-8 items-center justify-center rounded-md text-ink-3 transition-colors hover:bg-surface-3 hover:text-ink"
          >
            <PanelLeftClose className="h-[18px] w-[18px]" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <div className="px-3 pb-2">
        <button
          type="button"
          onClick={openCommandPalette}
          aria-label={collapsed ? "Search (Ctrl+K)" : undefined}
          className={cn(
            "group relative flex h-9 w-full items-center gap-2.5 rounded-lg border border-line bg-surface text-sm text-ink-3 shadow-xs transition-colors hover:border-line-strong hover:text-ink-2",
            collapsed ? "justify-center px-0" : "px-3"
          )}
        >
          <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
          {collapsed ? (
            <RailTip>Search · Ctrl K</RailTip>
          ) : (
            <>
              <span className="flex-1 text-left">Search</span>
              <kbd className="rounded border border-line bg-surface-2 px-1.5 font-sans text-[10px] font-medium text-ink-3" aria-hidden="true">
                Ctrl K
              </kbd>
              <span className="sr-only">(Ctrl+K)</span>
            </>
          )}
        </button>
      </div>

      <nav className={cn("flex-1 px-3 py-2", collapsed ? "overflow-visible" : "overflow-y-auto")} aria-label="Main">
        {!collapsed ? <p className="px-3 pb-2 pt-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-3">Workspace</p> : null}
        <ul className="space-y-0.5">
          {itemsFor(user).map((item) => {
            const Icon = ICONS[item.icon];
            const active = isActive(pathname, item.href);
            const badge = item.href === "/reviews" && reviews > 0 ? reviews : 0;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  aria-label={collapsed ? `${item.label}${badge ? `, ${badge} waiting` : ""}` : undefined}
                  className={cn(
                    "group relative flex h-9 items-center gap-3 rounded-lg text-sm font-medium transition-colors",
                    collapsed ? "justify-center" : "px-3",
                    active ? "bg-surface text-ink shadow-xs ring-1 ring-line" : "text-ink-2 hover:bg-surface-3/70 hover:text-ink"
                  )}
                >
                  {active ? <span className="absolute inset-y-2 -left-3 w-[3px] rounded-r-full bg-brand" aria-hidden="true" /> : null}
                  <Icon className={cn("h-[18px] w-[18px] shrink-0", active ? "text-brand-ink" : "text-ink-3 group-hover:text-ink-2")} aria-hidden="true" />
                  {!collapsed ? <span className="flex-1 truncate">{item.label}</span> : <RailTip>{item.label}</RailTip>}
                  {badge > 0 ? (
                    collapsed ? (
                      <span className="absolute right-1.5 top-1 h-2 w-2 rounded-full bg-brand ring-2 ring-sidebar" aria-hidden="true" />
                    ) : (
                      <span className="figures rounded-full bg-brand px-1.5 py-px text-[11px] font-semibold text-on-brand">
                        {badge > 99 ? "99+" : badge}
                        <span className="sr-only"> waiting</span>
                      </span>
                    )
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className={cn("space-y-1 border-t border-line p-3", collapsed && "flex flex-col items-center")}>
        {collapsed ? (
          <button
            type="button"
            onClick={onToggle}
            aria-label={toggleLabel}
            aria-expanded="false"
            className="group relative flex h-9 w-9 items-center justify-center rounded-md text-ink-3 transition-colors hover:bg-surface-3 hover:text-ink"
          >
            <PanelLeftOpen className="h-[18px] w-[18px]" aria-hidden="true" />
            <RailTip>Expand sidebar · [</RailTip>
          </button>
        ) : null}
        <div className="mb-1">
          <Link
            href="/preferences"
            aria-current={isActive(pathname, "/preferences") ? "page" : undefined}
            aria-label={collapsed ? "Preferences" : undefined}
            className={cn(
              "group relative flex h-9 items-center gap-3 rounded-lg text-sm font-medium transition-colors",
              collapsed ? "justify-center" : "px-3",
              isActive(pathname, "/preferences") ? "bg-surface text-ink shadow-xs ring-1 ring-line" : "text-ink-2 hover:bg-surface-3/70 hover:text-ink"
            )}
          >
            <Settings className="h-[18px] w-[18px] shrink-0 text-ink-3 group-hover:text-ink-2" aria-hidden="true" />
            {!collapsed ? <span className="flex-1 truncate">Preferences</span> : <RailTip>Preferences</RailTip>}
          </Link>
        </div>
        <UserMenu user={user} variant={collapsed ? "rail" : "sidebar"} />
      </div>
    </aside>
  );
}

/** The bar across the top: search and theme on desktop; brand, search, bell and account on phones. */
function TopBar({ user }: { user: AuthenticatedUser }) {
  return (
    <div className="sticky top-0 z-20 border-b border-line bg-canvas/80 backdrop-blur-md supports-[backdrop-filter]:bg-canvas/70 print:hidden">
      <div className="flex h-14 items-center gap-2 px-4 sm:px-6 lg:px-10">
        <Link href={homePathFor(user.role)} className="rounded-lg lg:hidden" aria-label="Nirmaan CSR workspace, go to home">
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
function MobileNav({ user }: { user: AuthenticatedUser }) {
  const pathname = usePathname();
  const items = itemsFor(user).slice(0, 5);
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 pb-safe backdrop-blur lg:hidden print:hidden" aria-label="Main">
      <ul className="mx-auto flex max-w-lg">
        {items.map((item) => {
          const Icon = ICONS[item.icon];
          const active = isActive(pathname, item.href);
          return (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn("flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors", active ? "text-brand-ink" : "text-ink-3 hover:text-ink")}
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
