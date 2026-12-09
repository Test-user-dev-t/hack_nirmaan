import { Card } from "@/components/ui/card";

export default function LoginLoading() {
  return (
    <div className="grid min-h-dvh place-items-center bg-slate-50 p-4 text-slate-900">
      <Card className="w-full max-w-md border-slate-200 p-6 text-slate-900 shadow-none sm:p-8">
        <p role="status" className="text-sm text-slate-600">Loading sign-in…</p>
      </Card>
    </div>
  );
}
