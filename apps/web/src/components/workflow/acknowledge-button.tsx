"use client";

import { apiPost } from "@/lib/api-client";
import { WorkflowForm } from "./actions";
import { interactionApi } from "./endpoints";

export function AcknowledgeButton({ id }: { id: string }) {
  return <WorkflowForm
    label="Acknowledge"
    refreshAfterSave={false}
    onSave={async () => {
      await apiPost(`${interactionApi(id)}/ack`, {});
      window.location.reload();
    }}
    success="Acknowledged."
  />;
}
