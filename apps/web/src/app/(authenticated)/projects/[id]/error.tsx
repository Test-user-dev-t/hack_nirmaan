"use client";

import { WorkspaceError } from "@/components/projects/workspace-error";

export default function ProjectError({ reset }: { reset: () => void }) {
  return <WorkspaceError title="Could not load this project section" backHref="/projects" reset={reset} />;
}
