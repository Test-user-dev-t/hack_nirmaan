"use client";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export function SessionUnavailable({ forbidden }: { forbidden: boolean }) {
  return (
    <Card className="w-full max-w-md space-y-4 border-slate-200 bg-white p-6 text-slate-900 shadow-none sm:p-8">
      <div className="space-y-1" role="alert">
        <h1 className="text-xl font-semibold">
          {forbidden ? "You do not have access to this workspace" : "Could not connect to ImpactHub"}
        </h1>
        <p className="text-sm text-slate-600">
          {forbidden ? "Contact your workspace administrator for help." : "Reload the page to try again."}
        </p>
      </div>
      {forbidden ? null : (
        <Button
          type="button"
          onClick={() => window.location.reload()}
        >
          Try again
        </Button>
      )}
    </Card>
  );
}
