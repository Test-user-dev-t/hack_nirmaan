"use client";

import { useRouter } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";

export default function FieldError({ reset }: { reset: () => void }) {
  const router = useRouter();
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <PageHeader title="Field workspace" />
      <Alert variant="error" title="Could not load your site" role="alert">
        <p>Check your connection and try again.</p>
        <Button type="button" variant="outline" className="mt-2 min-h-11" onClick={() => { router.refresh(); reset(); }}>Try again</Button>
      </Alert>
    </div>
  );
}
