"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Activity, Building2, CalendarDays, ClipboardCheck, FolderKanban, Handshake, Inbox,
  Layers, LayoutDashboard, LogOut, Menu, ShieldCheck, Smartphone, type LucideIcon,
} from "lucide-react";
import { homePathFor, type AuthenticatedUser } from "@nirman/shared";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";
import { NirmaanLogo } from "@/components/brand/logo";
import { Drawer, DrawerClose, DrawerContent, DrawerTrigger } from "@/components/ui/drawer";
import { toast } from "@/components/ui/toast";
import { NAV_GROUPS, navItemIsActive, visibleNavItems, type NavIconKey, type NavItem, type WorkCounts } from "./nav-items";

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

function WaitingBadge({ count }: { count: number | null | undefined }) {
  if (!count) return null;
  return (
    <span className="min-w-5 shrink-0 rounded-full bg-indigo-100 px-1 text-center text-xs font-semibold text-indigo-800 tabular-nums">
      {count > 99 ? "99+" : count}<span className="sr-only"> waiting</span>
    </span>
  );
}

function NavigationLink({ item, count, active, mobile, closeMenu }: {
  item: NavItem;
  count?: number | null;
  active: boolean;
  mobile?: boolean;
  closeMenu?: boolean;
}) {
  const Icon = ICONS[item.icon];
  const label = mobile ? item.shortLabel ?? item.label : item.label;
  const link = (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      aria-description={count && count > 99 ? `${count} waiting` : undefined}
      title={item.label}
      className={cn(
        "group relative rounded-lg font-medium transition-colors",
        active ? "bg-indigo-50 text-indigo-800" : "text-slate-700 hover:bg-slate-50 hover:text-slate-900",
        mobile
          ? "flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 px-1 py-1 text-center text-xs"
          : "flex min-h-11 items-center gap-2.5 px-2.5 py-2 text-sm [[data-sidebar=collapsed]_aside_&]:lg:justify-center",
      )}
    >
      <Icon className="size-[18px] shrink-0" aria-hidden="true" />
      <span className={mobile ? "leading-tight" : "min-w-0 flex-1 [[data-sidebar=collapsed]_aside_&]:lg:sr-only"}>
        {label}
      </span>
      {count ? (
        <span className={mobile ? "absolute right-1 top-0.5" : "[[data-sidebar=collapsed]_aside_&]:lg:absolute [[data-sidebar=collapsed]_aside_&]:lg:right-0 [[data-sidebar=collapsed]_aside_&]:lg:top-0"}>
          <WaitingBadge count={count} />
        </span>
      ) : null}
    </Link>
  );
  return closeMenu ? <DrawerClose asChild>{link}</DrawerClose> : link;
}

function NavLinks({ items, counts, closeMenu }: {
  items: NavItem[];
  counts: WorkCounts | null;
  closeMenu?: boolean;
}) {
  const pathname = usePathname();
  const view = useSearchParams().get("view");
  return (
    <nav aria-label="Main" className="flex-1 space-y-4 overflow-y-auto px-3 py-3">
      {NAV_GROUPS.map(({ id, label }) => {
        const group = items.filter((item) => item.group === id);
        if (group.length === 0) return null;
        return (
          <div key={id} role="group" aria-label={label}>
            <p aria-hidden="true" className="mb-1 px-2.5 text-xs font-semibold text-slate-500 [[data-sidebar=collapsed]_aside_&]:lg:hidden">{label}</p>
            <ul className="space-y-0.5">
              {group.map((item) => {
                return (
                  <li key={item.href}>
                    <NavigationLink item={item} count={item.count && counts ? counts[item.count] : null} active={navItemIsActive(item, pathname, view)} closeMenu={closeMenu} />
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

function SignOut() {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  async function signOut(): Promise<void> {
    setSigningOut(true);
    try {
      const result = await authClient.signOut();
      if (result.error) throw new Error(result.error.message);
      router.push("/login");
      router.refresh();
    } catch {
      toast.error("Could not sign out. Please try again.");
    } finally {
      setSigningOut(false);
    }
  }
  return (
    <div className="border-t border-slate-200 p-3">
      <button
        type="button"
        onClick={signOut}
        disabled={signingOut}
        aria-label="Sign out"
        title="Sign out"
        className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 [[data-sidebar=collapsed]_aside_&]:lg:justify-center"
      >
        <LogOut className="size-[18px] shrink-0" aria-hidden="true" />
        <span className="[[data-sidebar=collapsed]_aside_&]:lg:hidden">{signingOut ? "Signing out…" : "Sign out"}</span>
      </button>
    </div>
  );
}

export function Sidebar({ user, counts }: { user: AuthenticatedUser; counts: WorkCounts | null }) {
  const items = visibleNavItems(user.role);
  const compactItems = items.filter(({ href }) => ["/dashboard", "/projects", user.role === "ops" ? "/ops" : "/reviews"].includes(href));
  const pathname = usePathname();
  const view = useSearchParams().get("view");
  const moreIsCurrent = items.some((item) => navItemIsActive(item, pathname, view) && !compactItems.includes(item));

  return (
    <>
      <aside className="hidden border-r border-slate-200 bg-white print:!hidden lg:fixed lg:inset-y-0 lg:z-30 lg:flex lg:w-64 lg:flex-col lg:transition-[width] lg:duration-200 [[data-sidebar=collapsed]_&]:lg:w-16">
        <Link href={homePathFor(user.role)} className="mx-3 my-3 flex min-h-11 items-center rounded-lg px-2.5 [[data-sidebar=collapsed]_&]:lg:px-1">
          <span className="[[data-sidebar=collapsed]_&]:lg:sr-only"><NirmaanLogo tone="light" /></span>
          <span className="hidden [[data-sidebar=collapsed]_&]:lg:inline-flex"><NirmaanLogo compact /></span>
        </Link>
        <NavLinks items={items} counts={counts} />
        <SignOut />
      </aside>

      <nav aria-label="Quick navigation" className="workspace-bottom-bar fixed inset-x-0 bottom-0 z-30 flex border-t border-slate-200 bg-white px-2 pt-1 lg:hidden print:!hidden">
        <ul className="grid w-full grid-cols-4 gap-1">
          {compactItems.map((item) => (
            <li key={item.href}>
              <NavigationLink mobile item={item} count={item.count && counts ? counts[item.count] : null} active={navItemIsActive(item, pathname, view)} />
            </li>
          ))}
          <li>
            <Drawer key={`${pathname}:${view}`}>
              <DrawerTrigger asChild>
                <button
                  type="button"
                  aria-current={moreIsCurrent ? "true" : undefined}
                  className={cn("flex min-h-12 w-full flex-col items-center justify-center gap-1 rounded-lg px-1 py-1 text-xs font-medium", moreIsCurrent ? "bg-indigo-50 text-indigo-800" : "text-slate-700 hover:bg-slate-50")}
                >
                  <Menu className="size-[18px]" aria-hidden="true" />
                  More
                </button>
              </DrawerTrigger>
              <DrawerContent title="Menu" className="max-w-xs lg:hidden" bodyClassName="flex flex-col p-0">
                <NavLinks items={items} counts={counts} closeMenu />
                <SignOut />
              </DrawerContent>
            </Drawer>
          </li>
        </ul>
      </nav>
    </>
  );
}
