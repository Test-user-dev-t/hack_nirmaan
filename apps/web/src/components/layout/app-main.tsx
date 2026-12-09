"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const WIDTHS = { narrow: "max-w-3xl", default: "max-w-[1440px]", wide: "max-w-[1440px]" } as const;

function widthForPath(pathname: string): keyof typeof WIDTHS {
  if (
    pathname === "/dashboard" ||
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
    <main id="main" className={cn("mx-auto space-y-6 px-4 py-6 sm:px-6 lg:px-6 lg:py-6", WIDTHS[widthForPath(pathname)])}>
      {children}
    </main>
  );
}
