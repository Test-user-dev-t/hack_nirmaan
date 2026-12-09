export const themeOptions = ["light", "dark", "system"] as const;
export type Theme = (typeof themeOptions)[number];

export const THEME_STORAGE_KEY = "nirmaan.theme";
export const SYSTEM_THEME_QUERY = "(prefers-color-scheme: dark)";

export function readTheme(value: string | null | undefined): Theme {
  return value === "light" || value === "dark" ? value : "system";
}

// A parser-blocking script in the root head sets the theme before the page paints.
export const themeScript = `(()=>{let t;try{t=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)})}catch{}t=t==="light"||t==="dark"?t:"system";const h=document.documentElement;h.dataset.theme=t;h.classList.toggle("dark",t==="dark"||(t==="system"&&matchMedia(${JSON.stringify(SYSTEM_THEME_QUERY)}).matches))})();`;
