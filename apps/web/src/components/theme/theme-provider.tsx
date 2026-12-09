"use client";

import type { ReactNode } from "react";
import { ThemeProvider as NextThemes } from "next-themes";

/**
 * Light, dark or system theme. The choice is written to <html> by a small inline script before the
 * page paints, so there is never a flash of the wrong theme. Transitions are paused while switching.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  return (
    <NextThemes attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange storageKey="nirmaan-theme">
      {children}
    </NextThemes>
  );
}
