import { RouteSkeleton } from "@/components/feedback/route-skeleton";

export default function Loading() {
  return <div className="mx-auto max-w-6xl p-4 sm:p-6"><RouteSkeleton layout="dashboard" label="Loading workspace" /></div>;
}
