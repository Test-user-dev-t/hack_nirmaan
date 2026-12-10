import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <>
      <PageHeader title="Dashboard" />
      <p role="status" className="sr-only">Loading the dashboard</p>
      {["Your work", "Portfolio health"].map((title) => (
        <Card key={title} aria-busy="true">
          <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-5 w-1/2" />
          </CardContent>
        </Card>
      ))}
    </>
  );
}
