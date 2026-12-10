import { Skeleton } from "@/components/ui/skeleton";

export default function LoadingField() {
  return (
    <div role="status" className="mx-auto max-w-xl space-y-4">
      <p className="text-sm text-slate-700">Loading your site…</p>
      <Skeleton className="h-32 rounded-xl" />
      <Skeleton className="h-24 rounded-xl" />
    </div>
  );
}
