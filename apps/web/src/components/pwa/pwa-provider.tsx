"use client";

import { createContext, useEffect, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";

/** Chromium exposes this event when the browser is ready to offer installation. */
export interface InstallPromptEvent extends Event {
  prompt(): Promise<{ outcome: "accepted" | "dismissed" }>;
}

export const InstallPromptContext = createContext<{
  prompt: InstallPromptEvent | null;
  setPrompt: Dispatch<SetStateAction<InstallPromptEvent | null>>;
} | null>(null);

export function PwaProvider({ children }: { children: ReactNode }) {
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;

    const savePrompt = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPromptEvent);
    };
    const clearPrompt = () => setPrompt(null);

    window.addEventListener("beforeinstallprompt", savePrompt);
    window.addEventListener("appinstalled", clearPrompt);

    void navigator.serviceWorker.register("/sw.js").catch((error: unknown) => {
      console.warn("ImpactHub could not start offline support.", error);
    });

    return () => {
      window.removeEventListener("beforeinstallprompt", savePrompt);
      window.removeEventListener("appinstalled", clearPrompt);
    };
  }, []);

  return <InstallPromptContext.Provider value={{ prompt, setPrompt }}>{children}</InstallPromptContext.Provider>;
}
