"use client";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export default function ProjectError({ reset }: { reset: () => void }) {
  return (
    <Alert variant="error" title="The project could not load" role="alert">
      <Button type="button" variant="outline" className="mt-2" onClick={reset}>Try again</Button>
    </Alert>
  );
}
