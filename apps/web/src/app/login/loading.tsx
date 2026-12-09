import { LoadingRegion, Skeleton, SkeletonForm } from "@/components/feedback/skeleton";

export default function LoginLoading() {
  return (
    <main className="grid min-h-dvh grid-rows-[auto_1fr] bg-background lg:grid-cols-12 lg:grid-rows-1">
      <div aria-hidden="true" className="space-y-6 bg-primary p-4 sm:px-8 lg:col-span-5 lg:p-10">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="hidden h-48 w-full rounded-xl lg:block" />
      </div>
      <LoadingRegion label="Loading sign-in" navigation className="mx-auto w-full max-w-md px-4 pt-8 lg:col-span-7 lg:self-center lg:pt-0">
        <SkeletonForm fields={2} />
      </LoadingRegion>
    </main>
  );
}
