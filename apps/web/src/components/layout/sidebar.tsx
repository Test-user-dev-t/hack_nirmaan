"use client";

import { useState } from "react";
import { NavigationLink } from "@/components/feedback/navigation-link";
import { LogOut } from "lucide-react";
import { ROLE_LABELS, type AuthenticatedUser } from "@nirman/shared";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { activeNavItem, FIELD_TABS, homeForRole, navigationForRole } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { ImpactHubBrand } from "./impacthub-brand";
import { NAV_ICONS } from "./nav-items";

export function BrandLink({ role, compact }: { role: AuthenticatedUser["role"]; compact?: boolean }) {
  return (
    <NavigationLink href={homeForRole(role)} className="min-w-0 rounded-lg">
      <ImpactHubBrand compact={compact} />
    </NavigationLink>
  );
}

export function SignOutButton({ compact = false }: { compact?: boolean }) {
  const [signingOut, setSigningOut] = useState(false);
  const [failed, setFailed] = useState(false);

  async function signOut(): Promise<void> {
    setSigningOut(true);
    setFailed(false);
    try {
      const result = await authClient.signOut();
      if (!result.error) {
        window.location.replace("/login");
        return;
      }
    } catch {
      // Keep the user on the current screen so they can retry.
    }
    setSigningOut(false);
    setFailed(true);
  }

  return (
    <div className="relative">
      <Button
        type="button"
        variant="ghost"
        size={compact ? "icon" : "default"}
        loading={signingOut}
        aria-label="Sign out"
        title={compact ? "Sign out" : undefined}
        onClick={signOut}
        className={cn(
          "text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface focus-visible:ring-secondary",
          !compact && "w-full justify-start px-2.5",
        )}
      >
        {signingOut ? null : <LogOut aria-hidden="true" />}
        {compact ? null : (signingOut ? "Signing out…" : "Sign out")}
      </Button>
      {failed ? (
        <p
          role="alert"
          className={cn(
            "rounded-lg bg-error-container p-2 text-xs text-on-error-container",
            compact && "absolute bottom-full left-0 z-10 mb-2 w-40 max-lg:top-full max-lg:right-0 max-lg:bottom-auto max-lg:left-auto max-lg:mt-2",
          )}
        >
          Could not sign out. Try again.
        </p>
      ) : null}
    </div>
  );
}

/** Shared navigation and profile for the desktop sidebar and the mobile menu. */
export function SidebarContent({ user, pathname, collapsed = false, onNavigate }: {
  user: AuthenticatedUser;
  pathname: string;
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const items = navigationForRole(user.role);
  const active = activeNavItem(user.role === "field" ? FIELD_TABS : items, pathname);

  return (
    <>
      <nav aria-label="Main" className="flex-1 space-y-1 overflow-y-auto p-2 sm:p-3">
        {items.map((item) => {
          const Icon = NAV_ICONS[item.icon];
          const isActive = item.href === active?.href;
          return (
            <NavigationLink
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              aria-current={isActive ? "page" : undefined}
              title={collapsed ? item.label : undefined}
              className={cn(
                "flex min-h-11 items-center gap-2.5 rounded-lg px-2.5 text-[13px] font-medium transition-colors duration-100 lg:min-h-9",
                collapsed && "justify-center px-0",
                isActive
                  ? "bg-primary-container/10 text-primary"
                  : "text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface",
              )}
            >
              <Icon className="size-[18px] shrink-0" aria-hidden="true" />
              <span className={collapsed ? "sr-only" : undefined}>{item.label}</span>
            </NavigationLink>
          );
        })}
      </nav>
      <div className={cn("space-y-2 border-t border-outline-variant p-3", collapsed && "flex flex-col items-center")}>
        <div className={cn("flex items-center gap-2.5 p-1", collapsed && "p-0")} title={collapsed ? user.name : undefined}>
          <Avatar name={user.name} size="sm" className="bg-primary text-white" />
          <div className={cn("min-w-0", collapsed && "sr-only")}>
            <p className="truncate text-sm font-semibold">{user.name}</p>
            <p className="truncate text-xs text-on-surface-variant">{user.email}</p>
            <p data-testid="user-role-badge" className="truncate text-[11px] font-medium text-on-surface-variant">
              {ROLE_LABELS[user.role]}
            </p>
          </div>
        </div>
        <SignOutButton compact={collapsed} />
      </div>
    </>
  );
}
