"use client";

import { NavigationLink } from "@/components/feedback/navigation-link";
import { usePathname } from "next/navigation";
import { ClipboardList, FileClock, IdCard, LayoutDashboard, UsersRound } from "lucide-react";
import { cn } from "@/lib/utils";

const links = [
  { href: "/admin", label: "Overview", Icon: LayoutDashboard },
  { href: "/admin/accounts", label: "Accounts", Icon: UsersRound },
  { href: "/admin/account-requests", label: "Account requests", Icon: IdCard },
  { href: "/admin/requests", label: "Change requests", Icon: ClipboardList },
  { href: "/admin/audit", label: "Audit log", Icon: FileClock },
];

export function AdminNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Administration" className="flex flex-wrap gap-1 rounded-xl border border-stone-200 bg-white p-2">
      {links.map(({ href, label, Icon }) => {
        const active = pathname === href;
        return (
          <NavigationLink
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex min-h-10 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium",
              active ? "bg-indigo-50 text-indigo-700" : "text-slate-700 hover:bg-stone-100",
            )}
          >
            <Icon aria-hidden="true" className="size-4" />
            {label}
          </NavigationLink>
        );
      })}
    </nav>
  );
}
