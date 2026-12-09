"use client";

import { WorkspaceError } from "@/components/projects/workspace-error";

export default function DashboardError({ reset }: { reset: () => void }) {
  return <WorkspaceError title="Could not load the dashboard" reset={reset} />;
}
