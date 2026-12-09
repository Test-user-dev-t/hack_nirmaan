"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition } from "react";
import { AlertCircle } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export function WorkspaceError({ title, backHref, reset }: { title: string; backHref?: string; reset: () => void }) {
  const router = useRouter();
  function retry() {
    startTransition(() => {
      router.refresh();
      reset();
    });
  }

  return (
    <div role="alert">
      <EmptyState
        icon={AlertCircle}
        title={title}
        heading="h1"
        description="Try loading this page again."
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Button type="button" onClick={retry}>Try again</Button>
            {backHref ? <Link href={backHref} className={buttonVariants({ variant: "outline" })}>Back to projects</Link> : null}
          </div>
        }
      />
    </div>
  );
}
