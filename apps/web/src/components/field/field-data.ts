"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { FieldBlocker, FieldToday, FieldUpdate } from "@nirman/shared";
import { apiGet } from "@/lib/api-client";

export type FieldResult<T> =
  | { state: "loading" }
  | { state: "error"; error: unknown }
  | { state: "ready"; data: T };

export const getToday = () => apiGet<FieldToday>("/api/field/today");
export const getUpdates = () => apiGet<{ updates: FieldUpdate[] }>("/api/field/submissions");
export const getUpdate = (id: string) =>
  apiGet<{ update: FieldUpdate }>(`/api/field/submissions/${encodeURIComponent(id)}`);
export const getBlockers = () => apiGet<{ blockers: FieldBlocker[] }>("/api/field/blockers");

export function useFieldResource<T>(load: () => Promise<T>) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<FieldResult<T>>({ state: "loading" });

  useEffect(() => {
    let active = true;
    load().then(
      (data) => { if (active) setResult({ state: "ready", data }); },
      (error: unknown) => { if (active) setResult({ state: "error", error }); }
    );
    return () => { active = false; };
  }, [load, attempt]);

  function refresh() {
    setResult({ state: "loading" });
    setAttempt((value) => value + 1);
  }

  return { result, refresh };
}

function subscribeOnline(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

export function useOnline() {
  return useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => null);
}
