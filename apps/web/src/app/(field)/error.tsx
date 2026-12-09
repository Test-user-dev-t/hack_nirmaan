"use client";

import { FieldError, FieldHeading } from "@/components/field/field-ui";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto max-w-[420px] space-y-4 p-4">
      <FieldHeading title="ImpactHub Field" />
      <FieldError error={null} retry={reset} />
    </main>
  );
}
