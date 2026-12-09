import { LoaderCircle } from "lucide-react";

export function PendingSpinner() {
  return <LoaderCircle className="size-4 shrink-0 motion-safe:animate-spin" aria-hidden="true" />;
}
