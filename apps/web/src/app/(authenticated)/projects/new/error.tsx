"use client";

import { WorkspaceError } from "@/components/projects/workspace-error";

export default function NewProjectError({ reset }: { reset: () => void }) {
  return <WorkspaceError title="Could not load project setup" backHref="/projects" reset={reset} />;
}
