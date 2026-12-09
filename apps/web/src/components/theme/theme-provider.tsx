"use client";

import { createContext, useEffect, useState, type ReactNode } from "react";
import { readTheme, SYSTEM_THEME_QUERY, THEME_STORAGE_KEY, type Theme } from "./theme";

type ThemePreference = { theme: Theme; setTheme: (theme: Theme) => void };
export const ThemeContext = createContext<ThemePreference>({ theme: "system", setTheme: () => {} });

function applyTheme(theme: Theme, systemDark: boolean): void {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.classList.toggle("dark", theme === "dark" || (theme === "system" && systemDark));
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setPreference] = useState<Theme>("system");

  useEffect(() => {
    const system = window.matchMedia(SYSTEM_THEME_QUERY);
    const currentTheme = () => readTheme(document.documentElement.dataset.theme);
    const changeSystem = () => applyTheme(currentTheme(), system.matches);
    const changeStorage = (event: StorageEvent) => {
      if (event.storageArea !== window.localStorage) return;
      if (event.key !== THEME_STORAGE_KEY && event.key !== null) return;
      const next = readTheme(event.newValue);
      applyTheme(next, system.matches);
      setPreference(next);
    };

    setPreference(currentTheme());
    changeSystem();
    system.addEventListener("change", changeSystem);
    window.addEventListener("storage", changeStorage);
    return () => {
      system.removeEventListener("change", changeSystem);
      window.removeEventListener("storage", changeStorage);
    };
  }, []);

  function setTheme(next: Theme): void {
    applyTheme(next, window.matchMedia(SYSTEM_THEME_QUERY).matches);
    setPreference(next);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // The selection still applies for this visit when storage is blocked.
    }
  }

  return <ThemeContext.Provider value={{ theme, setTheme }}>{children}</ThemeContext.Provider>;
}
