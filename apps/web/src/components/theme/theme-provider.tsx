"use client";

import type { ReactNode } from "react";
import { ThemeProvider as NextThemes } from "next-themes";

/**
 * Light, dark or system theme. The choice is written to <html> by a small inline script before the
 * page paints, so there is never a flash of the wrong theme. Transitions are paused while switching.
 */
// The theme script only has to run from the server HTML. When React builds it in the browser (a
// client render), it never runs there and React warns about it, so the browser copy is marked as data.
const scriptProps = typeof window === "undefined" ? undefined : ({ type: "text/plain" } as const);

export function ThemeProvider({ children }: { children: ReactNode }) {
  return (
    <NextThemes
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      storageKey="nirmaan-theme"
      scriptProps={scriptProps}
    >
      {children}
    </NextThemes>
  );
}
