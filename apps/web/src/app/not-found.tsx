import Link from "next/link";
import { MapPinOff } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

export const metadata = { title: "Page not found" };

/** Plain wording, no blame, and a way back. */
export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-4">
      <div className="max-w-md text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-surface-2 text-ink-3" aria-hidden="true">
          <MapPinOff className="h-6 w-6" />
        </span>
        <h1 className="mt-6 font-display text-3xl font-semibold text-ink">Page not found</h1>
        <p className="mt-3 text-ink-3">
          If you typed the address, check it is correct. If you followed a link, the page may have moved or you may not have access to it.
        </p>
        <Link href="/dashboard" className={buttonVariants({ className: "mt-8" })}>
          Go to the dashboard
        </Link>
      </div>
    </main>
  );
}
