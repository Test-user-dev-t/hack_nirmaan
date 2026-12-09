import { Card } from "@/components/ui/card";

export default function LoginLoading() {
  return (
    <main className="impacthub grid min-h-dvh place-items-center bg-surface p-4 text-on-surface">
      <Card className="w-full max-w-md border-outline-variant p-6 text-on-surface shadow-none sm:p-8">
        <div role="status"><h1 className="text-sm text-on-surface-variant">Loading sign-in…</h1></div>
      </Card>
    </main>
  );
}
