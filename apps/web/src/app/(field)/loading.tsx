import { RouteSkeleton } from "@/components/feedback/route-skeleton";

export default function Loading() {
  return <div className="mx-auto max-w-[420px] p-4"><RouteSkeleton layout="fieldHome" label="Loading field workspace" /></div>;
}
