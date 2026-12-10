"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertTriangle,
  Bell,
  ChevronRight,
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
import { hasRole, type AuthenticatedUser } from "@nirman/shared";
import { canReviewInUi } from "@/lib/ui-permissions";
import { cn } from "@/lib/utils";
import { apiGet } from "@/lib/api-client";
import { NirmaanLogo, NirmaanMark } from "@/components/brand/logo";
import { NAV_ITEMS, ROLE_NAMES, homePathFor, type NavIconKey, type NavItem } from "@/components/layout/nav-items";
import { openCommandPalette } from "@/components/layout/command-palette";
import { ThemeSwitch } from "@/components/theme/theme-toggle";
import { NotificationBell, useNotifications } from "./notifications";
import { UserMenu } from "./user-menu";

const ICONS: Record<NavIconKey, typeof LayoutDashboard> = {
  dashboard: LayoutDashboard,
  ops: Inbox,
  escalations: AlertTriangle,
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

function pageTitleFor(pathname: string, user: AuthenticatedUser): string {
  if (pathname === "/preferences") return "Preferences";
  const found = itemsFor(user).find((item) => isActive(pathname, item.href));
  if (found) return found.href === "/dashboard" ? "Portfolio overview" : found.label;
  if (pathname.startsWith("/grants/")) return "Grant detail";
  return "Workspace";
}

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
      <div className={cn("min-w-0 transition-[padding] duration-200 ease-out print:pl-0", collapsed ? "lg:pl-[68px]" : "lg:pl-[236px]")}>
        <TopBar user={user} />
        <StatusStrip user={user} />
        {children}
      </div>
      <MobileNav user={user} />
    </>
  );
}

function Sidebar({ user, collapsed, onToggle }: { user: AuthenticatedUser; collapsed: boolean; onToggle: () => void }) {
  const pathname = usePathname();
  const reviews = useReviewCount(canReviewInUi(user));
  const { unread, open: openInbox } = useNotifications();
  const toggleLabel = collapsed ? "Expand sidebar" : "Collapse sidebar";

  return (
    <aside
      className={cn(
        "fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-line bg-sidebar transition-[width] duration-200 ease-out lg:flex print:hidden",
        collapsed ? "w-[68px] px-2.5 py-5" : "w-[236px] px-3.5 pb-4 pt-6"
      )}
      aria-label="Main"
    >
      <div className={cn("flex items-center pb-5", collapsed ? "flex-col gap-2 px-0.5" : "justify-between px-1")}>
        <Link href={homePathFor(user.role)} className="rounded-lg" aria-label="Nirmaan CSR workspace, go to home">
          {collapsed ? <NirmaanMark /> : <NirmaanLogo tone="auto" />}
        </Link>
        <button
          type="button"
          onClick={onToggle}
          aria-label={toggleLabel}
          aria-expanded={!collapsed}
          title={`${toggleLabel} ( [ )`}
          className="flex h-7 w-7 items-center justify-center rounded-md text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink"
        >
          {collapsed ? <PanelLeftOpen className="h-4 w-4" aria-hidden="true" /> : <PanelLeftClose className="h-4 w-4" aria-hidden="true" />}
        </button>
      </div>

      {!collapsed ? (
        <div className="mb-5 flex items-center gap-2.5 rounded-lg border border-line bg-surface px-2.5 py-2.5">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-brand-soft text-xs font-bold text-brand-ink">
            N
          </span>
          <span className="min-w-0">
            <span className="block truncate text-xs font-semibold text-ink">
              {user.role === "donor" ? "Funder portal" : "Nirmaan Foundation"}
            </span>
            <span className="block truncate text-[11px] text-ink-3">{ROLE_NAMES[user.role]}</span>
          </span>
        </div>
      ) : null}

      <nav className={cn("flex-1", collapsed ? "overflow-visible" : "overflow-y-auto")} aria-label="Main">
        {!collapsed ? <p className="px-2.5 pb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-ink-3">Workspace</p> : null}
        <ul className="space-y-0.5">
          {itemsFor(user).map((item) => {
            const Icon = ICONS[item.icon];
            const active = isActive(pathname, item.href);
            const badge = item.href === "/reviews" && reviews > 0 ? reviews : 0;
            const label = item.href === "/dashboard" ? "Overview" : item.label;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  aria-label={collapsed ? `${label}${badge ? `, ${badge} waiting` : ""}` : undefined}
                  className={cn(
                    "group relative flex h-10 items-center gap-2.5 rounded-md text-[13px] font-medium transition-colors",
                    collapsed ? "justify-center" : "px-2.5",
                    active ? "bg-brand-soft font-semibold text-brand-ink" : "text-ink-3 hover:bg-surface-2 hover:text-ink"
                  )}
                >
                  {active && !collapsed ? <span className="absolute inset-y-2 -left-3.5 w-[3px] rounded-r bg-brand" aria-hidden="true" /> : null}
                  <Icon className={cn("h-[17px] w-[17px] shrink-0", active ? "text-brand-ink" : "text-ink-3 group-hover:text-ink")} aria-hidden="true" />
                  {!collapsed ? <span className="flex-1 truncate">{label}</span> : <RailTip>{label}</RailTip>}
                  {badge > 0 ? (
                    collapsed ? (
                      <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-brand ring-2 ring-sidebar" aria-hidden="true" />
                    ) : (
                      <span className="figures rounded-full bg-brand px-1.5 py-px text-[10px] font-semibold text-on-brand">
                        {badge > 99 ? "99+" : badge}
                      </span>
                    )
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="mt-auto space-y-0.5 pt-4">
        {!collapsed ? <p className="px-2.5 pb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-ink-3">Personal</p> : null}
        <button
          type="button"
          onClick={openInbox}
          aria-label={collapsed ? `Inbox${unread ? `, ${unread} unread` : ""}` : undefined}
          className={cn(
            "group relative flex h-10 w-full items-center gap-2.5 rounded-md text-[13px] font-medium text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink",
            collapsed ? "justify-center" : "px-2.5"
          )}
        >
          <Bell className="h-[17px] w-[17px] shrink-0" aria-hidden="true" />
          {!collapsed ? (
            <>
              <span className="flex-1 text-left">Inbox</span>
              {unread > 0 ? (
                <span className="figures rounded-md bg-surface-2 px-1.5 py-0.5 text-[11px] font-semibold text-ink-2">
                  {unread > 99 ? "99+" : unread}
                </span>
              ) : null}
            </>
          ) : (
            <RailTip>Inbox</RailTip>
          )}
        </button>

        <Link
          href="/preferences"
          aria-current={isActive(pathname, "/preferences") ? "page" : undefined}
          aria-label={collapsed ? "Preferences" : undefined}
          className={cn(
            "group relative flex h-10 items-center gap-2.5 rounded-md text-[13px] font-medium transition-colors",
            collapsed ? "justify-center" : "px-2.5",
            isActive(pathname, "/preferences") ? "bg-brand-soft font-semibold text-brand-ink" : "text-ink-3 hover:bg-surface-2 hover:text-ink"
          )}
        >
          <Settings className="h-[17px] w-[17px] shrink-0" aria-hidden="true" />
          {!collapsed ? <span className="flex-1 truncate">Preferences</span> : <RailTip>Preferences</RailTip>}
        </Link>

        <div className="pt-2">
          <UserMenu user={user} variant={collapsed ? "rail" : "sidebar"} />
        </div>
      </div>
    </aside>
  );
}

function TopBar({ user }: { user: AuthenticatedUser }) {
  const pathname = usePathname();
  const title = pageTitleFor(pathname, user);
  return (
    <div className="sticky top-0 z-20 border-b border-line bg-surface pt-safe print:hidden">
      <div className="flex h-[62px] items-center gap-3 px-4 sm:px-7">
        <Link href={homePathFor(user.role)} className="rounded-lg lg:hidden" aria-label="Nirmaan CSR workspace">
          <NirmaanLogo tone="auto" />
        </Link>
        <div className="hidden items-center gap-2 text-xs text-ink-3 lg:flex">
          <span>Workspace</span>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          <strong className="font-semibold text-ink">{title}</strong>
        </div>
        <div className="flex-1" />
        <button
          type="button"
          onClick={openCommandPalette}
          className="hidden h-9 min-w-[190px] items-center gap-2 rounded-md border border-line bg-canvas px-3 text-xs text-ink-3 transition-colors hover:border-line-strong hover:text-ink lg:flex"
        >
          <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="flex-1 text-left">Find anything</span>
          <kbd className="rounded border border-line bg-surface px-1.5 py-0.5 font-sans text-[10px] text-ink-3">Ctrl K</kbd>
        </button>
        <button
          type="button"
          onClick={openCommandPalette}
          className="flex h-9 w-9 items-center justify-center rounded-md text-ink-2 hover:bg-surface-2 hover:text-ink lg:hidden"
          aria-label="Search"
        >
          <Search className="h-4 w-4" aria-hidden="true" />
        </button>
        <ThemeSwitch size="sm" />
        <NotificationBell />
        <div className="lg:hidden">
          <UserMenu user={user} variant="compact" />
        </div>
      </div>
    </div>
  );
}

function StatusStrip({ user }: { user: AuthenticatedUser }) {
  return (
    <div className="flex min-h-[34px] items-center justify-between gap-3 border-b border-line bg-ok-soft px-4 py-1 text-[11px] text-ok-ink sm:px-7 print:hidden">
      <span className="flex items-center gap-2 font-medium">
        <span className="h-1.5 w-1.5 rounded-full bg-ok" aria-hidden="true" />
        Live workspace · Connected to API
      </span>
      <span className="font-medium">{ROLE_NAMES[user.role]}</span>
    </div>
  );
}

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
