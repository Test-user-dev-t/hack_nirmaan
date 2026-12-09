"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { panelClass } from "@/components/requirements/workflow-ui";

export default function ErrorPage({ reset }: { reset: () => void }) {
  const router = useRouter();
  return (
    <div role="alert" className={`${panelClass} space-y-3 text-[#003C7A]`}>
      <p>Could not load this page.</p>
      <Button variant="outline" onClick={() => { router.refresh(); reset(); }}>Try again</Button>
    </div>
  );
}
