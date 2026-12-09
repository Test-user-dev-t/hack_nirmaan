"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { NavigationLink } from "@/components/feedback/navigation-link";
import { usePathname } from "next/navigation";
import { Menu, PanelLeft, Search, X } from "lucide-react";
import type { AuthenticatedUser } from "@nirman/shared";
import { Button } from "@/components/ui/button";
import { activeNavItem, FIELD_TABS, homeForRole, navigationForRole } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { AppMain } from "./app-main";
import { CommandPalette, openCommandPalette } from "./command-palette";
import { NAV_ICONS } from "./nav-items";
import { BrandLink, SidebarContent, SignOutButton } from "./sidebar";

const SIDEBAR_STORAGE_KEY = "nirmaan.sidebar-collapsed";
const ICON_BUTTON = "border-outline-variant bg-surface-container-lowest text-on-surface-variant shadow-none transition-colors duration-100 hover:bg-surface-container-low hover:text-on-surface focus-visible:ring-secondary";

function FieldTabs({ pathname }: { pathname: string }) {
  const active = activeNavItem(FIELD_TABS, pathname);
  return (
    <nav
      aria-label="Field tabs"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-outline-variant bg-surface-container-lowest pb-[env(safe-area-inset-bottom)] lg:left-(--sidebar-width) print:hidden"
    >
      <div className="mx-auto grid h-14 max-w-lg grid-cols-3">
        {FIELD_TABS.map((item) => {
          const Icon = NAV_ICONS[item.icon];
          return (
            <NavigationLink
              key={item.href}
              href={item.href}
              aria-current={item === active ? "page" : undefined}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold focus-visible:outline-offset-[-3px]",
                item === active
                  ? "bg-primary-container/10 text-primary"
                  : "text-on-surface-variant hover:bg-surface-container-low",
              )}
            >
              <Icon className="size-5" aria-hidden="true" />
              {item.label}
            </NavigationLink>
          );
        })}
      </div>
    </nav>
  );
}

function trapMenuKeys(event: KeyboardEvent<HTMLDialogElement>): void {
  event.stopPropagation();
  if (event.key !== "Tab") return;
  const items = event.currentTarget.querySelectorAll<HTMLElement>("a[href], button:not([disabled])");
  const first = items[0];
  const last = items[items.length - 1];
  if (event.shiftKey && document.activeElement === first && last) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last && first) {
    event.preventDefault();
    first.focus();
  }
}

/** The signed-in frame persists across routes in the authenticated layout. */
export function AppShell({ user, children }: { user: AuthenticatedUser; children: ReactNode }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menu = useRef<HTMLDialogElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const isField = user.role === "field";
  const current = activeNavItem(isField ? FIELD_TABS : navigationForRole(user.role), pathname);

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true");
    } catch {
      // The sidebar still works when browser storage is unavailable.
    }
    const desktop = window.matchMedia("(min-width: 64rem)");
    const closeOnDesktop = () => {
      if (desktop.matches) menu.current?.close();
    };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  useEffect(() => menu.current?.close(), [pathname]);

  function toggleSidebar(): void {
    const next = !collapsed;
    setCollapsed(next);
    try {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
    } catch {
      // The preference applies for this visit.
    }
  }

  function showMenu(): void {
    menu.current?.showModal();
    setMenuOpen(true);
    closeButton.current?.focus();
  }

  return (
    <div className={cn(
      "impacthub min-h-screen bg-surface text-sm text-on-surface",
      collapsed ? "[--sidebar-width:4rem]" : "[--sidebar-width:15rem]",
    )}>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-4 focus:z-50 focus:rounded-lg focus:bg-surface-container-lowest focus:px-4 focus:py-2 focus:font-medium">
        Skip to content
      </a>
      <aside
        id="desktop-sidebar"
        className="fixed inset-y-0 left-0 z-30 hidden w-(--sidebar-width) flex-col border-r border-outline-variant bg-surface-container-lowest lg:flex print:!hidden"
      >
        <div className={cn("flex h-14 shrink-0 items-center px-4", collapsed && "justify-center px-0")}>
          <BrandLink role={user.role} compact={collapsed} />
        </div>
        <SidebarContent user={user} pathname={pathname} collapsed={collapsed} />
      </aside>

      <div className={cn("min-w-0 lg:ml-(--sidebar-width) print:ml-0", isField && "pb-[calc(3.5rem+env(safe-area-inset-bottom))] print:pb-0")}>
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-2 border-b border-outline-variant bg-surface-container-lowest px-4 sm:gap-4 sm:px-6 print:hidden">
          <div className="hidden min-w-0 items-center gap-3 lg:flex">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className={ICON_BUTTON}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-controls="desktop-sidebar"
              aria-expanded={!collapsed}
              onClick={toggleSidebar}
            >
              <PanelLeft aria-hidden="true" />
            </Button>
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-[13px]">
              <NavigationLink href={homeForRole(user.role)} className="shrink-0 rounded-xs text-on-surface-variant hover:underline">Nirmaan ImpactHub</NavigationLink>
              {current ? (
                <>
                  <span className="text-outline" aria-hidden="true">/</span>
                  <span className="truncate font-semibold">{current.label}</span>
                </>
              ) : null}
            </nav>
          </div>
          <div className="min-w-0 lg:hidden"><BrandLink role={user.role} /></div>
          <div className="flex shrink-0 items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className={cn(ICON_BUTTON, "lg:w-60 lg:justify-start lg:bg-surface lg:px-3")}
              aria-label="Search (Ctrl or Command + K)"
              onClick={openCommandPalette}
            >
              <Search aria-hidden="true" />
              <span className="hidden flex-1 text-left text-[13px] lg:inline">Search</span>
              <kbd className="hidden rounded-sm border border-outline-variant px-1 font-mono text-[10px] lg:inline" aria-hidden="true">Ctrl K</kbd>
            </Button>
            {isField ? (
              <div className="lg:hidden"><SignOutButton compact /></div>
            ) : (
              <Button
                ref={menuButton}
                type="button"
                variant="outline"
                size="icon"
                className={cn(ICON_BUTTON, "lg:hidden")}
                aria-label="Open menu"
                aria-expanded={menuOpen}
                aria-controls="mobile-menu"
                onClick={showMenu}
              >
                <Menu aria-hidden="true" />
              </Button>
            )}
          </div>
        </header>
        <AppMain>{children}</AppMain>
        {isField ? <FieldTabs pathname={pathname} /> : null}
      </div>

      <CommandPalette user={user} />
      {!isField ? (
        <dialog
          id="mobile-menu"
          ref={menu}
          aria-label="Menu"
          onClose={() => {
            setMenuOpen(false);
            menuButton.current?.focus();
          }}
          onClick={(event) => {
            if (event.target === event.currentTarget) menu.current?.close();
          }}
          onKeyDown={trapMenuKeys}
          className="motion-sheet fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-72 max-w-[85vw] bg-surface-container-lowest text-on-surface backdrop:bg-black/40 print:hidden"
        >
          <div className="flex h-full flex-col">
            <div className="flex shrink-0 items-center justify-between gap-2 px-4 py-3">
              <BrandLink role={user.role} />
              <Button
                ref={closeButton}
                type="button"
                variant="ghost"
                size="icon"
                className="shrink-0 text-on-surface-variant hover:bg-surface-container-low focus-visible:ring-secondary"
                aria-label="Close menu"
                onClick={() => menu.current?.close()}
              >
                <X aria-hidden="true" />
              </Button>
            </div>
            <SidebarContent user={user} pathname={pathname} onNavigate={() => menu.current?.close()} />
          </div>
        </dialog>
      ) : null}
    </div>
  );
}
