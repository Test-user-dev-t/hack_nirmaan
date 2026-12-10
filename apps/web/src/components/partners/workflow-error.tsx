"use client";

import { useRouter } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export function WorkflowError({ reset }: { reset: () => void }) {
  const router = useRouter();
  return (
    <Alert role="alert" variant="error" title="This page could not be loaded">
      <p className="mb-2">Try loading the page again.</p>
      <Button type="button" size="sm" variant="outline" onClick={() => { router.refresh(); reset(); }}>Try again</Button>
    </Alert>
  );
}
