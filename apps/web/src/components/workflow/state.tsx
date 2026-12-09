import { Alert } from "@/components/ui/alert";

export function WorkflowState({ state, empty, error }: {
  state: "empty" | "forbidden" | "error";
  empty: string;
  error: string;
}) {
  if (state === "empty") return <p className="text-sm text-nirmaan-blue">{empty}</p>;
  return <Alert role="alert" variant="error">
    {state === "forbidden" ? "You do not have permission to view this information." : error}
  </Alert>;
}
