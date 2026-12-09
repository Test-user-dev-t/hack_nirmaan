"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Building2,
  CalendarDays,
  ClipboardCheck,
  FolderKanban,
  Handshake,
  Inbox,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  ShieldCheck,
  Smartphone,
  X,
  type LucideIcon,
} from "lucide-react";
import { homePathFor, type AuthenticatedUser } from "@nirman/shared";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";
import { NirmaanLogo } from "@/components/brand/logo";
import { CommandPalette, openCommandPalette } from "./command-palette";
import { NAV_ITEMS, ROLE_NAMES, type NavIconKey } from "./nav-items";
import { NotificationBell } from "./notification-bell";

const ICONS: Record<NavIconKey, LucideIcon> = {
  dashboard: LayoutDashboard,
  inbox: Inbox,
  ops: Activity,
  projects: FolderKanban,
  reviews: ClipboardCheck,
  calendar: CalendarDays,
  partners: Handshake,
  programs: Layers,
  admin: ShieldCheck,
  field: Smartphone,
  portal: Building2,
};

const GROUP_LABELS: Record<string, string> = {
  work: "Workspace",
  funders: "CSR & Programmes",
  admin: "Governance",
};

function Brand({ href, compact = false }: { href: string; compact?: boolean }) {
  return (
    <Link href={href} className="rounded-lg">
      <NirmaanLogo compact={compact} />
    </Link>
  );
}

function SearchButton() {
  return (
    <div className="px-3 pb-3">
      <button
        type="button"
        onClick={openCommandPalette}
        className="flex w-full items-center gap-3 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-slate-400 transition-colors hover:border-white/20 hover:bg-white/10 hover:text-slate-200"
      >
        <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="flex-1 text-left [[data-sidebar=collapsed]_&]:lg:hidden">Search</span>
        <kbd className="rounded border border-white/15 px-1.5 text-[10px] font-medium text-slate-400 [[data-sidebar=collapsed]_&]:lg:hidden" aria-hidden="true">
          Ctrl K
        </kbd>
        <span className="sr-only">(Ctrl+K)</span>
      </button>
    </div>
  );
}

function NavLinks({ user, onNavigate }: { user: AuthenticatedUser; onNavigate?: () => void }) {
  const pathname = usePathname();
  const visible = NAV_ITEMS.filter((item) => item.roles.includes(user.role));
  return (
    <nav aria-label="Main" className="flex-1 space-y-1 overflow-y-auto px-3">
      {visible.map((item, idx) => {
        const Icon = ICONS[item.icon];
        const showGroup =
          GROUP_LABELS[item.group] &&
          (idx === 0 || visible[idx - 1]?.group !== item.group);
        const active =
          pathname === item.href ||
          pathname.startsWith(`${item.href}/`) ||
          (item.href === "/partners" && pathname.startsWith("/grants"));
        return (
          <div key={item.href}>
            {showGroup ? (
              <p className="px-3 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400 [[data-sidebar=collapsed]_&]:lg:hidden">
                {GROUP_LABELS[item.group]}
              </p>
            ) : null}
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              title={item.label}
              className={cn(
                "group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                active ? "bg-white/10 text-white" : "text-slate-300 hover:bg-white/5 hover:text-white"
              )}
            >
              <Icon className={cn("h-[18px] w-[18px] shrink-0", active ? "text-indigo-300" : "text-slate-400 group-hover:text-slate-200")} aria-hidden="true" />
              <span className="truncate [[data-sidebar=collapsed]_&]:lg:hidden">{item.label}</span>
            </Link>
          </div>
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
        <div className="min-w-0 flex-1 [[data-sidebar=collapsed]_&]:lg:hidden">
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
        title="Sign out"
        className="mt-1 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-white/5 hover:text-white disabled:opacity-60"
      >
        <LogOut className="h-[18px] w-[18px] shrink-0 text-slate-400" aria-hidden="true" />
        <span className="[[data-sidebar=collapsed]_&]:lg:hidden">{signingOut ? "Signing out..." : "Sign out"}</span>
      </button>
    </div>
  );
}

/** Fixed collapsible sidebar on desktop; compact bar with search, notifications & slide-in menu on mobile. */
export function Sidebar({ user }: { user: AuthenticatedUser }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const openButton = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);
  const home = homePathFor(user.role);

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (wasOpen.current && !open) openButton.current?.focus();
    wasOpen.current = open;
  }, [open]);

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
      <aside className="hidden print:!hidden lg:fixed lg:inset-y-0 lg:z-30 lg:flex lg:w-64 [[data-sidebar=collapsed]_&]:lg:w-16 lg:flex-col lg:transition-[width] lg:duration-200">
        <div className={panel}>
          <div className="px-5 py-5 [[data-sidebar=collapsed]_&]:lg:px-4">
            <span className="[[data-sidebar=collapsed]_&]:lg:hidden"><Brand href={home} /></span>
            <span className="hidden [[data-sidebar=collapsed]_&]:lg:inline-flex"><Brand href={home} compact /></span>
          </div>
          <SearchButton />
          <NavLinks user={user} />
          <UserBlock user={user} />
        </div>
      </aside>

      <div className="sticky top-0 z-30 flex h-14 print:hidden items-center justify-between border-b border-slate-800 bg-slate-900 px-4 lg:hidden">
        <Brand href={home} />
        <div className="flex items-center gap-1.5">
          <NotificationBell />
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
              <Brand href={home} />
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
