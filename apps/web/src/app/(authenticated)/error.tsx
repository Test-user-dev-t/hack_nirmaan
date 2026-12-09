"use client";

import { useEffect } from "react";
import Link from "next/link";
import { RefreshCw, ServerCrash } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";

/**
 * When a page fails to load. Says what happened in plain words, says that saved work is safe (a
 * page load saves nothing), offers a retry, and gives a short reference staff can quote.
 */
export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const offline = typeof navigator !== "undefined" && !navigator.onLine;
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center py-16 text-center" role="alert">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-2 text-ink-3" aria-hidden="true">
        <ServerCrash className="h-6 w-6" />
      </span>
      <h1 className="mt-6 font-display text-2xl font-semibold text-ink">
        {offline ? "This page needs a connection" : "This page didn't load"}
      </h1>
      <p className="mt-3 text-ink-3">
        {offline
          ? "You're offline. Connect to the internet, then try again."
          : "Something went wrong on our side. Anything you saved earlier is safe; nothing on this page was changed."}
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button onClick={reset}>
          <RefreshCw aria-hidden="true" />
          Try again
        </Button>
        <Link href="/dashboard" className={buttonVariants({ variant: "outline" })}>
          Go to the dashboard
        </Link>
      </div>
      {error.digest ? (
        <p className="mt-8 text-xs text-ink-3">
          If this keeps happening, tell the support team this reference: <span className="figures font-mono text-ink-2">{error.digest}</span>
        </p>
      ) : null}
    </div>
  );
}
