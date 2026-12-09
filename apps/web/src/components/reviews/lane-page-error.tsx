"use client";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export function LanePageError({ reset, title }: { reset: () => void; title: string }) {
  return (
    <Alert variant="error" role="alert">
      <h1 className="font-semibold">{title}</h1>
      <p>Try loading this page again.</p>
      <Button type="button" variant="outline" size="sm" className="mt-2" onClick={reset}>Try again</Button>
    </Alert>
  );
}
