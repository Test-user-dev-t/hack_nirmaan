import { CardSkeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div role="status" className="space-y-4">
      <span className="sr-only">Loading page…</span>
      <CardSkeleton />
      <CardSkeleton lines={5} />
    </div>
  );
}
