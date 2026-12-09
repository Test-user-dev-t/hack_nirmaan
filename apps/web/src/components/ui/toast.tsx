"use client";

import { useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { Toaster as Sonner, toast as sonner } from "sonner";

/*
 * One feedback pattern for the whole app:
 * - the button that started an action shows it is working (Button `loading`);
 * - a toast confirms small, reversible news ("Saved", "Marked as read") and goes after 5 seconds,
 *   pausing while the pointer or keyboard focus is on it;
 * - failures stay until dismissed, and errors that belong to a form stay inline in the form.
 * The toast region is always in the page, so screen readers announce new toasts.
 */

const SUCCESS_MS = 5000;

export const toast = {
  success: (message: string, description?: string) => sonner.success(message, { description, duration: SUCCESS_MS }),
  info: (message: string, description?: string) => sonner.info(message, { description, duration: SUCCESS_MS }),
  /** Stays until dismissed: people must not miss a failure. */
  error: (message: string, description?: string) => sonner.error(message, { description, duration: Infinity }),
  /** A short message with one action, such as "Undo" or "View". */
  action: (message: string, label: string, onClick: () => void, description?: string) =>
    sonner(message, { description, duration: 8000, action: { label, onClick } }),
  dismiss: (id?: string | number) => sonner.dismiss(id),
};

const subscribe = () => () => {};

/** Mounted once in the root layout. Follows the colour theme. */
export function Toaster() {
  const { resolvedTheme } = useTheme();
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  return (
    <Sonner
      theme={mounted && resolvedTheme === "dark" ? "dark" : "light"}
      position="bottom-right"
      closeButton
      richColors
      visibleToasts={3}
      offset={{ bottom: 24, right: 24 }}
      mobileOffset={{ bottom: 88 }}
      toastOptions={{
        classNames: {
          toast: "!rounded-xl !border-line !shadow-lg !font-sans",
          title: "!text-sm !font-medium",
          description: "!text-sm",
        },
      }}
      containerAriaLabel="Notifications"
    />
  );
}
