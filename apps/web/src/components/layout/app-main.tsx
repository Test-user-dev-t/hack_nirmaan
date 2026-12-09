"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const WIDTHS = { narrow: "max-w-3xl", default: "max-w-6xl", wide: "max-w-7xl" } as const;

function widthForPath(pathname: string): keyof typeof WIDTHS {
  if (
    pathname === "/dashboard" ||
    pathname === "/projects" ||
    pathname === "/reviews" ||
    /^\/partners\/[^/]+\/report$/.test(pathname)
  ) {
    return "wide";
  }
  return pathname === "/forbidden" ? "narrow" : "default";
}

export function AppMain({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <main id="main" className={cn("mx-auto space-y-6 px-4 pb-28 pt-6 sm:px-6 lg:px-10 lg:pb-12 lg:pt-8", WIDTHS[widthForPath(pathname)])}>
      {children}
    </main>
  );
}
