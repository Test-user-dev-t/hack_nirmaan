"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronsUpDown, LogOut, Settings } from "lucide-react";
import type { AuthenticatedUser } from "@nirman/shared";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";
import { ThemeSwitch } from "@/components/theme/theme-toggle";
import { toast } from "@/components/ui/toast";
import { ROLE_NAMES } from "@/components/layout/nav-items";

/**
 * Who is signed in, the colour theme, and sign out. Opens upwards from the sidebar and downwards
 * from the phone header. Esc or a click outside closes it.
 */
export function UserMenu({ user, variant }: { user: AuthenticatedUser; variant: "sidebar" | "rail" | "compact" }) {
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const router = useRouter();

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function signOut(): Promise<void> {
    setSigningOut(true);
    try {
      await authClient.signOut();
      router.push("/login");
      router.refresh();
    } catch {
      setSigningOut(false);
      toast.error("Couldn't sign you out", "Check your connection and try again.");
    }
  }

  const role = ROLE_NAMES[user.role] ?? user.role;
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "flex items-center gap-3 rounded-lg text-left transition-colors hover:bg-surface-2",
          variant === "sidebar" ? "w-full p-2" : variant === "rail" ? "h-11 w-11 justify-center p-0" : "h-10 rounded-full p-0.5"
        )}
      >
        <Avatar name={user.name} size={variant === "sidebar" ? "md" : "sm"} />
        {variant === "sidebar" ? (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-ink">{user.name}</span>
              <span className="block truncate text-xs text-ink-3">{role}</span>
            </span>
            <ChevronsUpDown className="h-4 w-4 shrink-0 text-ink-3" aria-hidden="true" />
          </>
        ) : (
          <span className="sr-only">Account and theme for {user.name}</span>
        )}
      </button>
      {open ? (
        <div
          id={menuId}
          className={cn(
            "motion-pop absolute z-50 w-72 rounded-xl border border-line bg-surface p-2 shadow-lg",
            variant === "sidebar" ? "bottom-full left-0 mb-2" : variant === "rail" ? "bottom-0 left-full ml-3" : "right-0 top-full mt-2"
          )}
        >
          <div className="px-3 py-2">
            <p className="truncate text-sm font-semibold text-ink">{user.name}</p>
            <p className="truncate text-sm text-ink-3">{user.email}</p>
            <p className="mt-1 text-xs font-medium text-brand-ink">{role}</p>
          </div>
          <div className="my-1 border-t border-line" />
          <div className="flex items-center justify-between gap-3 px-3 py-2">
            <span className="text-sm text-ink-2">Theme</span>
            <ThemeSwitch size="sm" />
          </div>
          <div className="my-1 border-t border-line" />
          <Link
            href="/preferences"
            onClick={() => setOpen(false)}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-sm text-ink-2 hover:bg-surface-2 hover:text-ink"
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
            Preferences
          </Link>
          <button
            type="button"
            onClick={signOut}
            disabled={signingOut}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-sm text-ink-2 hover:bg-surface-2 hover:text-ink disabled:opacity-60"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            {signingOut ? "Signing out…" : "Sign out"}
          </button>
        </div>
      ) : null}
    </div>
  );
}
