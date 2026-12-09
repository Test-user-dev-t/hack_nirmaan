"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { WifiOff } from "lucide-react";
import { toast } from "@/components/ui/toast";

function subscribe(onChange: () => void): () => void {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/**
 * A calm, neutral notice when the connection drops (offline is a situation, not an error), and a
 * short "Back online" when it returns. It says plainly what still works.
 */
export function OfflineBanner() {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  const wasOffline = useRef(false);

  useEffect(() => {
    if (!online) wasOffline.current = true;
    else if (wasOffline.current) {
      wasOffline.current = false;
      toast.success("Back online");
    }
  }, [online]);

  if (online) return null;
  return (
    <div role="status" className="motion-fade sticky top-0 z-50 flex items-center justify-center gap-2 border-b border-line bg-surface-3 px-4 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] text-sm text-ink-2">
      <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>You&apos;re offline. You can keep reading this page; saving needs a connection.</span>
    </div>
  );
}
