"use client";

import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";

export default function DashboardError({ retry }: { retry: () => void }) {
  return (
    <>
      <PageHeader title="Dashboard" />
      <EmptyState
        icon={AlertTriangle}
        title="Could not load the dashboard"
        description="Try again to see your work and project health."
        action={<Button onClick={retry}>Try again</Button>}
      />
    </>
  );
}
