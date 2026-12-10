import { WifiOff } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

export const metadata = { title: "You are offline" };

/** Shown by the service worker when a page cannot load. Holds no project data. */
export default function Offline() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-4">
      <div className="max-w-md text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-surface-2 text-ink-3" aria-hidden="true">
          <WifiOff className="h-6 w-6" />
        </span>
        <h1 className="mt-6 font-display text-3xl font-semibold text-ink">You are offline</h1>
        <p className="mt-3 text-ink-3">
          ImpactHub needs a connection to show project data. Check your signal or Wi-Fi, then try again.
        </p>
        {/* A full page load, not client navigation, so it really retries the network. */}
        <a href="/dashboard" className={buttonVariants({ className: "mt-8" })}>
          Try again
        </a>
      </div>
    </main>
  );
}
