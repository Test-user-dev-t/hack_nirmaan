"use client";

import { WorkspaceError } from "@/components/projects/workspace-error";

export default function AuthenticatedError({ reset }: { reset: () => void }) {
  return <WorkspaceError title="Could not load this page" reset={reset} />;
}
