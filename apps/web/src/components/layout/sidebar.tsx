"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LoaderCircle, LogOut, Menu, Search, X } from "lucide-react";
import type { AuthenticatedUser } from "@nirman/shared";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";
import { NirmaanLogo } from "@/components/brand/logo";
import { CommandPalette, openCommandPalette } from "./command-palette";
import { NotificationBell } from "@/components/shell/notifications";
import { ThemeSwitch } from "@/components/theme/theme-toggle";
import { LinkPendingIndicator } from "./link-pending-indicator";
import { InstallAppButton } from "@/components/pwa/install-app-button";
import { NAV_ICONS, ROLE_NAMES } from "./nav-items";
import { activeNavItem, homeForRole, navigationForRole } from "@/lib/navigation";

function Brand({ href, compact = false }: { href: string; compact?: boolean }) {
  return (
    <Link href={href} className="rounded-lg">
      <NirmaanLogo tone="light" size={compact ? "sm" : "md"} />
    </Link>
  );
}

function NavLinks({ user, onNavigate }: { user: AuthenticatedUser; onNavigate?: () => void }) {
  const pathname = usePathname();
  const items = navigationForRole(user.role);
  const current = activeNavItem(items, pathname.startsWith("/grants/") ? "/partners" : pathname);
  return (
    <nav aria-label="Main" className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-1">
      {items.map((item) => {
        const Icon = NAV_ICONS[item.icon];
        const active = current?.href === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "group flex min-h-11 items-center gap-3 rounded-lg border-l-4 border-transparent px-3 py-2 text-sm font-medium transition-colors",
              active ? "border-nirmaan-yellow bg-nirmaan-blue text-white hover:bg-indigo-800" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            )}
          >
            <Icon className={cn("h-[18px] w-[18px]", active ? "text-white" : "text-slate-400 group-hover:text-slate-700")} aria-hidden="true" />
            {item.label}
            <LinkPendingIndicator />
          </Link>
        );
      })}
    </nav>
  );
}

function UserBlock({ user }: { user: AuthenticatedUser }) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  async function signOut(): Promise<void> {
    setSigningOut(true);
    try {
      await authClient.signOut();
      router.push("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }
  return (
    <div className="border-t border-slate-200 p-3">
      <div className="flex items-center gap-3 rounded-lg px-2 py-2">
        <Avatar name={user.name} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-slate-900">{user.name}</p>
          <p className="truncate text-xs text-slate-500">{user.email}</p>
          <span data-testid="user-role-badge" className="mt-1 inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-600">
            {ROLE_NAMES[user.role]}
          </span>
        </div>
      </div>
      <ThemeSwitch size="sm" className="my-2" />
      <InstallAppButton />
      <button
        type="button"
        onClick={signOut}
        disabled={signingOut}
        className="mt-1 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:opacity-60"
      >
        {signingOut ? <LoaderCircle className="h-[18px] w-[18px] animate-spin text-slate-500" aria-hidden="true" /> : <LogOut className="h-[18px] w-[18px] text-slate-500" aria-hidden="true" />}
        {signingOut ? "Signing out..." : "Sign out"}
      </button>
    </div>
  );
}

/** Fixed sidebar on large screens; a top bar with a slide-in menu on phones and tablets. */
export function Sidebar({ user }: { user: AuthenticatedUser }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const openButton = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);

  useEffect(() => setOpen(false), [pathname]);

  // Focus returns to the menu button when the menu closes.
  useEffect(() => {
    if (wasOpen.current && !open) openButton.current?.focus();
    wasOpen.current = open;
  }, [open]);

  // While open: Escape closes, and Tab stays inside the menu.
  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent): void {
      if (event.key === "Escape") {
        setOpen(false);
        return;
      }
      if (event.key !== "Tab" || !dialog.current) return;
      const items = dialog.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled])");
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const panel = "flex h-full flex-col border-r border-slate-200 border-t-4 border-t-nirmaan-blue bg-white";
  return (
    <>
      <aside className="hidden print:!hidden lg:fixed lg:inset-y-0 lg:z-30 lg:flex lg:w-64 lg:flex-col">
        <div className={panel}>
          <div className="px-5 py-5"><Brand href={homeForRole(user.role)} /></div>
          <NavLinks user={user} />
          <UserBlock user={user} />
        </div>
      </aside>

      <div className="sticky top-0 z-30 flex h-16 print:hidden items-center justify-between border-b border-slate-200 bg-white px-4 lg:hidden">
        <Brand href={homeForRole(user.role)} compact />
        <div className="flex items-center gap-1">
          <NotificationBell />
          <InstallAppButton compact />
          <button
            type="button"
            onClick={openCommandPalette}
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          >
            <Search className="h-5 w-5" aria-hidden="true" />
            <span className="sr-only">Search</span>
          </button>
          <button
            ref={openButton}
            type="button"
            onClick={() => setOpen(true)}
            aria-expanded={open}
            aria-controls="mobile-menu"
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
            <span className="sr-only">Open menu</span>
          </button>
        </div>
      </div>
      <CommandPalette user={user} />

      {open ? (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu" id="mobile-menu">
          <div className="motion-fade absolute inset-0 bg-slate-950/50" onClick={() => setOpen(false)} aria-hidden="true" />
          <div ref={dialog} className={cn(panel, "motion-slide-in relative w-72 max-w-[85%]")}>
            <div className="flex items-center justify-between px-5 py-4">
              <Brand href={homeForRole(user.role)} />
              <button type="button" onClick={() => setOpen(false)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100" autoFocus>
                <X className="h-5 w-5" aria-hidden="true" />
                <span className="sr-only">Close menu</span>
              </button>
            </div>
            <NavLinks user={user} onNavigate={() => setOpen(false)} />
            <UserBlock user={user} />
          </div>
        </div>
      ) : null}
    </>
  );
}
