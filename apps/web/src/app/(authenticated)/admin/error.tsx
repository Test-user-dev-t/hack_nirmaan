"use client";

import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div role="alert">
      <EmptyState
        icon={AlertCircle}
        title="This page could not load"
        description="Try loading it again."
        action={<Button onClick={reset}>Try again</Button>}
      />
    </div>
  );
}
