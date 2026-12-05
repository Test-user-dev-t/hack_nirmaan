"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import type { AuthenticatedUser } from "@nirman/shared";
import { authClient } from "@/lib/auth-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface AppHeaderProps {
  user: AuthenticatedUser;
}

/** Top navigation bar displaying the current user's role and a sign-out action. */
export function AppHeader({ user }: AppHeaderProps) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut(): Promise<void> {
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
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-center gap-4">
          <span className="text-lg font-semibold text-slate-900">
            Nirman CSR Tracker
          </span>
          <nav aria-label="Main" className="flex flex-wrap gap-3 text-sm font-medium text-teal-800">
            <Link href="/dashboard" className="hover:underline">
              Dashboard
            </Link>
            <Link href="/projects" className="hover:underline">
              Projects
            </Link>
            {user.role === "ops" ? null : (
              <>
                <Link href="/reviews" className="hover:underline">
                  Review queue
                </Link>
                <Link href="/partners" className="hover:underline">
                  Partners
                </Link>
              </>
            )}
          </nav>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="text-right">
            <p className="text-sm font-medium text-slate-900">{user.name}</p>
            <p className="text-xs text-slate-500">{user.email}</p>
          </div>
          <Badge data-testid="user-role-badge" aria-label={`Role: ${user.role}`}>
            {user.role}
          </Badge>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleSignOut}
            disabled={signingOut}
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>{signingOut ? "Signing out..." : "Sign out"}</span>
          </Button>
        </div>
      </div>
    </header>
  );
}
