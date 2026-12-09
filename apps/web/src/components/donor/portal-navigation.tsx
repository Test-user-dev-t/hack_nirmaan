"use client";

import { NavigationLink } from "@/components/feedback/navigation-link";
import { usePathname } from "next/navigation";
import { FileText, FolderKanban, LogOut } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

const NAVIGATION = [
  { href: "/donor", label: "Funded projects", icon: FolderKanban },
  { href: "/donor/reports", label: "Issued reports", icon: FileText },
] as const;

export function DonorNavigation() {
  const pathname = usePathname();

  return (
    <nav aria-label="Donor portal" className="flex flex-wrap gap-1 lg:flex-col">
      {NAVIGATION.map(({ href, label, icon: Icon }) => {
        const current = pathname === href;
        const active = current || (href === "/donor" && pathname.startsWith("/donor/projects/"));

        return (
          <NavigationLink
            key={href}
            href={href}
            aria-current={current ? "page" : active ? "location" : undefined}
            className={cn(
              "flex min-h-11 items-center gap-2 rounded-lg px-2 text-[13px] font-medium transition-colors lg:px-3",
              active ? "bg-[#e6f4ee] text-[#003629]" : "text-[#4a524d] hover:bg-[#f4f3ee]",
            )}
          >
            <Icon className="size-4 shrink-0" aria-hidden="true" />
            {label}
          </NavigationLink>
        );
      })}
    </nav>
  );
}

export function DonorSignOut() {
  const [signingOut, setSigningOut] = useState(false);
  const [failed, setFailed] = useState(false);

  async function signOut() {
    setSigningOut(true);
    setFailed(false);

    try {
      const { error } = await authClient.signOut();
      if (!error) {
        window.location.assign("/login");
        return;
      }
      setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="text-right">
      <Button
        type="button"
        variant="ghost"
        className="text-[#003629] hover:bg-[#e6f4ee] hover:text-[#003629]"
        loading={signingOut}
        onClick={signOut}
      >
        {signingOut ? null : <LogOut aria-hidden="true" />}
        {signingOut ? "Signing out…" : "Sign out"}
      </Button>
      {failed ? <p role="alert" className="text-xs text-red-800">Sign-out failed. Try again.</p> : null}
    </div>
  );
}
