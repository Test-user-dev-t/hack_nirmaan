"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useContext } from "react";
import { NativeSelect } from "@/components/ui/native-select";
import { readTheme, themeOptions } from "./theme";
import { ThemeContext } from "./theme-provider";

const icons = { light: Sun, dark: Moon, system: Monitor };
const labels = { light: "Light", dark: "Dark", system: "System" };

export function ThemeToggle() {
  const { theme, setTheme } = useContext(ThemeContext);
  const Icon = icons[theme];

  return (
    <label className="relative grid size-9 shrink-0 place-items-center rounded-lg border border-border bg-card text-muted-foreground hover:bg-muted has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring print:hidden">
      <Icon className="size-4" aria-hidden="true" />
      <NativeSelect
        aria-label="Theme"
        title="Theme"
        value={theme}
        onChange={(event) => setTheme(readTheme(event.currentTarget.value))}
        className="absolute inset-0 h-full cursor-pointer opacity-0"
      >
        {themeOptions.map((option) => <option key={option} value={option}>{labels[option]}</option>)}
      </NativeSelect>
    </label>
  );
}
