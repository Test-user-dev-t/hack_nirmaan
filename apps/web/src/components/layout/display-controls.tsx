"use client";

import { useEffect, useState } from "react";
import { Moon, PanelLeftClose, PanelLeftOpen, Sun, Type } from "lucide-react";

type Theme = "light" | "dark";
type TextSize = "md" | "lg";

const THEME_KEY = "nirman:theme";
const TEXT_KEY = "nirman:text-size";
const SIDEBAR_KEY = "nirman:sidebar";

function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
}

function applyTextSize(size: TextSize): void {
  document.documentElement.dataset.textSize = size;
}

function applySidebar(collapsed: boolean): void {
  document.documentElement.dataset.sidebar = collapsed ? "collapsed" : "expanded";
}

/** Browser-persisted dark mode, readable text size, and sidebar collapse toggle (DECISIONS.md #68). */
export function DisplayControls({ showSidebarToggle = false }: { showSidebarToggle?: boolean }) {
  const [theme, setTheme] = useState<Theme>("light");
  const [textSize, setTextSize] = useState<TextSize>("md");
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    const savedTheme = localStorage.getItem(THEME_KEY) as Theme | null;
    const osDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;
    const nextTheme = savedTheme ?? (osDark ? "dark" : "light");
    const savedSize = (localStorage.getItem(TEXT_KEY) as TextSize | null) ?? "md";
    const savedSidebar = localStorage.getItem(SIDEBAR_KEY) === "collapsed";
    setTheme(nextTheme);
    setTextSize(savedSize);
    setCollapsed(savedSidebar);
    applyTheme(nextTheme);
    applyTextSize(savedSize);
    applySidebar(savedSidebar);
  }, []);

  function toggleTheme(): void {
    const next: Theme = theme === "dark" ? "light" : "dark";
    setTheme(next);
    localStorage.setItem(THEME_KEY, next);
    applyTheme(next);
  }

  function toggleTextSize(): void {
    const next: TextSize = textSize === "lg" ? "md" : "lg";
    setTextSize(next);
    localStorage.setItem(TEXT_KEY, next);
    applyTextSize(next);
  }

  function toggleSidebar(): void {
    const next = !collapsed;
    setCollapsed(next);
    localStorage.setItem(SIDEBAR_KEY, next ? "collapsed" : "expanded");
    applySidebar(next);
  }

  return (
    <div className="flex items-center gap-1">
      {showSidebarToggle ? (
        <button
          type="button"
          onClick={toggleSidebar}
          aria-pressed={collapsed}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="hidden h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 lg:inline-flex"
        >
          {collapsed ? <PanelLeftOpen className="h-4 w-4" aria-hidden="true" /> : <PanelLeftClose className="h-4 w-4" aria-hidden="true" />}
        </button>
      ) : null}
      <button
        type="button"
        onClick={toggleTextSize}
        aria-pressed={textSize === "lg"}
        aria-label={textSize === "lg" ? "Switch to standard text size" : "Switch to larger reading text"}
        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
      >
        <Type className="h-4 w-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={toggleTheme}
        aria-pressed={theme === "dark"}
        aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
      >
        {theme === "dark" ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
      </button>
    </div>
  );
}
