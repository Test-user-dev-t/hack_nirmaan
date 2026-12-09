"use client";

import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export default function DonorError() {
  return (
    <div>
      <h1 className="mb-4 text-2xl font-semibold">Donor portal</h1>
      <div role="alert">
        <EmptyState
          icon={CircleAlert}
          title="This page couldn’t load"
          description="Try reloading the page."
          action={<Button variant="outline" onClick={() => window.location.reload()}>Reload page</Button>}
        />
      </div>
    </div>
  );
}
