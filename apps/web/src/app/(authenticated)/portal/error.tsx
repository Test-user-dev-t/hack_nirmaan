"use client";

import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";

export default function PortalError({ retry }: { retry: () => void }) {
  return (
    <Alert variant="error" title="We couldn’t load this page">
      <p>Try again, or return to your funded projects.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button onClick={retry}>Try again</Button>
        <Link href="/portal" className={buttonVariants({ variant: "outline" })}>Funded projects</Link>
      </div>
    </Alert>
  );
}
