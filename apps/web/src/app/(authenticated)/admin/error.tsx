"use client";

import { useRouter } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export default function AdminError({ reset }: { reset: () => void }) {
  const router = useRouter();

  return (
    <Alert title="Could not load this page" variant="error" role="alert">
      <Button variant="outline" onClick={() => { router.refresh(); reset(); }}>Try again</Button>
    </Alert>
  );
}
