import { Card } from "@/components/ui/card";

export default function LoginLoading() {
  return (
    <main className="impacthub grid min-h-dvh place-items-center bg-background p-4 text-foreground">
      <Card className="w-full max-w-md border-border p-6 text-foreground shadow-none sm:p-8">
        <p role="status" className="text-sm text-muted-foreground">Loading sign-in…</p>
      </Card>
    </main>
  );
}
