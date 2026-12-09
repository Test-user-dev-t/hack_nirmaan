"use client";

import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { DonorHeading } from "./portal-ui";

export function DonorLoadError({ heading, message }: { heading: string; message: string }) {
  return (
    <div className="space-y-4">
      <DonorHeading title={heading} />
      <div role="alert">
        <EmptyState
          icon={CircleAlert}
          title={message}
          action={<Button variant="outline" onClick={() => window.location.reload()}>Try again</Button>}
        />
      </div>
    </div>
  );
}
