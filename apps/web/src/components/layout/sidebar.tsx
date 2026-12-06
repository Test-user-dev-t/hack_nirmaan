"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ClipboardCheck, FolderKanban, Handshake, LayoutDashboard, LogOut, Menu, Search, X } from "lucide-react";
import type { AuthenticatedUser } from "@nirman/shared";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";
import { CommandPalette, openCommandPalette } from "./command-palette";
import { NAV_ITEMS, ROLE_NAMES } from "./nav-items";

const ICONS = { dashboard: LayoutDashboard, projects: FolderKanban, reviews: ClipboardCheck, partners: Handshake };

function Brand() {
  return (
    <Link href="/dashboard" className="flex items-center gap-2.5 rounded-lg">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 text-sm font-bold text-white shadow-sm" aria-hidden="true">
        N
      </span>
      <span className="leading-tight">
        <span className="block text-sm font-semibold text-white">Nirmaan</span>
        <span className="block text-[11px] text-slate-400">CSR Tracker</span>
      </span>
    </Link>
  );
}

/** Opens the Ctrl+K search. Shows the shortcut so people learn it. */
function SearchButton() {
  return (
    <div className="px-3 pb-3">
      <button
        type="button"
        onClick={openCommandPalette}
        className="flex w-full items-center gap-3 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-slate-400 transition-colors hover:border-white/20 hover:bg-white/10 hover:text-slate-200"
      >
        <Search className="h-4 w-4" aria-hidden="true" />
        <span className="flex-1 text-left">Search</span>
        <kbd className="rounded border border-white/15 px-1.5 text-[10px] font-medium text-slate-400" aria-hidden="true">Ctrl K</kbd>
        <span className="sr-only">(Ctrl+K)</span>
      </button>
    </div>
  );
}

function NavLinks({ user, onNavigate }: { user: AuthenticatedUser; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="flex-1 space-y-1 px-3">
      {NAV_ITEMS.filter((item) => !item.roles || item.roles.includes(user.role)).map((item) => {
        const Icon = ICONS[item.icon];
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`) || (item.href === "/partners" && pathname.startsWith("/grants"));
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              active ? "bg-white/10 text-white" : "text-slate-300 hover:bg-white/5 hover:text-white"
            )}
          >
            <Icon className={cn("h-[18px] w-[18px]", active ? "text-indigo-300" : "text-slate-400 group-hover:text-slate-200")} aria-hidden="true" />
            {item.label}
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
    <div className="border-t border-white/10 p-3">
      <div className="flex items-center gap-3 rounded-lg px-2 py-2">
        <Avatar name={user.name} tone="dark" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-white">{user.name}</p>
          <p className="truncate text-xs text-slate-400">{user.email}</p>
          <span data-testid="user-role-badge" className="mt-1 inline-block rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-300">
            {ROLE_NAMES[user.role]}
          </span>
        </div>
      </div>
      <button
        type="button"
        onClick={signOut}
        disabled={signingOut}
        className="mt-1 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-white/5 hover:text-white disabled:opacity-60"
      >
        <LogOut className="h-[18px] w-[18px] text-slate-400" aria-hidden="true" />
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

  const panel = "flex h-full flex-col bg-slate-900";
  return (
    <>
      <aside className="hidden print:!hidden lg:fixed lg:inset-y-0 lg:z-30 lg:flex lg:w-64 lg:flex-col">
        <div className={panel}>
          <div className="px-5 py-5"><Brand /></div>
          <SearchButton />
          <NavLinks user={user} />
          <UserBlock user={user} />
        </div>
      </aside>

      <div className="sticky top-0 z-30 flex h-14 print:hidden items-center justify-between border-b border-slate-800 bg-slate-900 px-4 lg:hidden">
        <Brand />
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={openCommandPalette}
            className="rounded-lg p-2 text-slate-300 hover:bg-white/10 hover:text-white"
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
            className="rounded-lg p-2 text-slate-300 hover:bg-white/10 hover:text-white"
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
              <Brand />
              <button type="button" onClick={() => setOpen(false)} className="rounded-lg p-2 text-slate-300 hover:bg-white/10" autoFocus>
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
