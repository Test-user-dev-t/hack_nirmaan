import { Skeleton } from "@/components/ui/skeleton";

export default function PortalLoading() {
  return (
    <div className="space-y-5" aria-busy="true">
      <p role="status" className="text-sm text-slate-600">Loading your funder portal…</p>
      <Skeleton className="h-12 w-2/3" />
      <Skeleton className="h-36" />
      <Skeleton className="h-36" />
    </div>
  );
}
