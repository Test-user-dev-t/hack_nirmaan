"use client";

import { useRouter } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export default function AdminError({ reset }: { reset: () => void }) {
  const router = useRouter();

  return (
    <Alert variant="error" role="alert">
      <h1 className="font-semibold">Could not load this page</h1>
      <Button variant="outline" onClick={() => { router.refresh(); reset(); }}>Try again</Button>
    </Alert>
  );
}
