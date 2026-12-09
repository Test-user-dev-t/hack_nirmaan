"use client";

import { WorkspaceError } from "@/components/projects/workspace-error";

export default function ProjectsError({ reset }: { reset: () => void }) {
  return <WorkspaceError title="Could not load projects" reset={reset} />;
}
