"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export function AppMain({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const narrow = pathname === "/forbidden";

  return (
    <main
      id="main"
      className={cn(
        "mx-auto min-w-0 w-full space-y-6 px-4 pb-28 pt-6 sm:px-7 lg:px-8 lg:pb-12 lg:pt-8",
        narrow ? "max-w-3xl" : "max-w-[1460px]"
      )}
    >
      {children}
    </main>
  );
}
