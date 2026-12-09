"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { CheckCircle2, Info, X, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

type ToastKind = "success" | "error" | "info";

interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
  description?: string;
}

const DURATION_MS = 5000;
const MAX_VISIBLE = 3;

// A tiny module-level store: toasts survive client navigation (e.g. a save that redirects).
let items: ToastItem[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function push(kind: ToastKind, message: string, description?: string): number {
  const id = nextId++;
  items = [...items, { id, kind, message, description }].slice(-MAX_VISIBLE);
  emit();
  return id;
}

function dismiss(id: number): void {
  items = items.filter((item) => item.id !== id);
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const EMPTY: ToastItem[] = [];

/** Show a short confirmation in the corner. Errors that belong to a form stay inline in the form. */
export const toast = {
  success: (message: string, description?: string) => push("success", message, description),
  error: (message: string, description?: string) => push("error", message, description),
  info: (message: string, description?: string) => push("info", message, description),
  dismiss,
};

const ICONS = { success: CheckCircle2, error: XCircle, info: Info } as const;
const ICON_COLOURS = { success: "text-success", error: "text-destructive", info: "text-primary" } as const;

function ToastCard({ item }: { item: ToastItem }) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const Icon = ICONS[item.kind];

  function start(): void {
    timer.current = setTimeout(() => dismiss(item.id), DURATION_MS);
  }
  function stop(): void {
    clearTimeout(timer.current);
  }

  useEffect(() => {
    start();
    return stop;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one timer per toast
  }, []);

  return (
    <li
      onMouseEnter={stop}
      onMouseLeave={start}
      onFocus={stop}
      onBlur={start}
      className="toast-in pointer-events-auto flex w-full items-start gap-3 rounded-xl border border-border bg-card p-4 shadow-lg ring-1 ring-overlay/5"
    >
      <Icon className={cn("mt-0.5 size-5 shrink-0", ICON_COLOURS[item.kind])} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-foreground">
          {item.kind === "error" ? <span className="sr-only">Error: </span> : null}
          {item.message}
        </p>
        {item.description ? <p className="mt-0.5 text-sm text-muted-foreground">{item.description}</p> : null}
      </div>
      <button
        type="button"
        onClick={() => dismiss(item.id)}
        className="-m-1 rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
        aria-label="Dismiss notification"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </li>
  );
}

/** Renders the toasts. Mounted once in the root layout; the live region is always present. */
export function Toaster() {
  const list = useSyncExternalStore(subscribe, () => items, () => EMPTY);
  return (
    <div
      aria-live="polite"
      aria-relevant="additions"
      className="pointer-events-none fixed inset-x-4 bottom-4 z-[60] flex justify-center sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-96 print:hidden"
    >
      <ol className="flex w-full flex-col gap-2">
        {list.map((item) => (
          <ToastCard key={item.id} item={item} />
        ))}
      </ol>
    </div>
  );
}
