"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, ClipboardList, Leaf, LogOut, Upload } from "lucide-react";
import { useState, type ReactNode } from "react";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useOnline } from "./field-data";

const tabs = [
  { label: "Tasks", href: "/field/tasks", Icon: ClipboardList },
  { label: "Submit", href: "/field/submit", Icon: Upload },
  { label: "Alerts", href: "/field/alerts", Icon: Bell },
];

export function FieldShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const online = useOnline();
  const [signingOut, setSigningOut] = useState(false);
  const [failedSignOut, setFailedSignOut] = useState(false);

  async function signOut() {
    setSigningOut(true);
    setFailedSignOut(false);
    try {
      const { error } = await authClient.signOut();
      if (error) throw error;
      window.location.assign("/login");
    } catch {
      setFailedSignOut(true);
      setSigningOut(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-[420px] flex-col bg-background text-foreground sm:border-x sm:border-border">
      <a href="#field-main" className="sr-only z-20 focus:not-sr-only focus:absolute focus:bg-card focus:p-3">
        Skip to content
      </a>
      <header className="flex min-h-14 flex-wrap items-center justify-between gap-x-2 border-b border-border bg-card px-4">
        <Link href="/field" aria-label="ImpactHub Field home" className="flex min-h-11 items-center gap-2 rounded text-sm font-semibold">
          <span className="grid size-7 shrink-0 place-items-center rounded bg-primary text-primary-foreground"><Leaf className="size-4" aria-hidden="true" /></span>
          ImpactHub Field
        </Link>
        <div className="flex items-center gap-1">
          {online !== null ? (
            <Badge role="status" variant={online ? "success" : "warning"}>{online ? "Online" : "Offline"}</Badge>
          ) : null}
          <ThemeToggle />
          <Button type="button" aria-label="Sign out" title="Sign out" variant="ghost" size="icon" className="size-11 focus-visible:ring-ring" disabled={signingOut} onClick={signOut}>
            <LogOut aria-hidden="true" />
          </Button>
        </div>
      </header>
      <main id="field-main" tabIndex={-1} className="flex-1 space-y-4 p-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))]">
        {failedSignOut ? <Alert variant="error" role="alert">Could not sign out. Check your connection and try again.</Alert> : null}
        {children}
      </main>
      <nav aria-label="Field navigation" className="fixed inset-x-0 bottom-0 z-10 mx-auto grid max-w-[420px] grid-cols-3 border-t border-border bg-card pb-[env(safe-area-inset-bottom)]">
        {tabs.map(({ label, href, Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`)
            || (label === "Tasks" && (pathname === "/field" || pathname.startsWith("/field/activities/")))
            || (label === "Alerts" && pathname.startsWith("/field/updates/"));
          return (
            <Link key={href} href={href} aria-current={active ? (pathname === href ? "page" : "location") : undefined} className={cn(
              "flex min-h-14 flex-col items-center justify-center gap-0.5 border-t-2 px-1 text-xs font-medium outline-offset-[-3px] hover:bg-muted",
              active ? "border-primary bg-primary-muted text-primary" : "border-transparent text-muted-foreground"
            )}>
              <Icon className="size-5" aria-hidden="true" />
              {label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
