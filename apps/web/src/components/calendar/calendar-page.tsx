import { CalendarSkeleton } from "@/components/feedback/route-skeleton";
import { LoadingRegion } from "@/components/feedback/skeleton";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { ApiRequestError } from "@/lib/api-error";
import { apiGet } from "@/lib/api-server";
import type { CalendarItem } from "@/lib/api-types/calendar";
import { requireServerSession } from "@/lib/session";
import { calendarPeriod, type CalendarPeriod, type CalendarQuery } from "./calendar-dates";
import { CalendarControls, CalendarSchedule } from "./calendar-schedule";
import { Alert } from "@/components/ui/alert";

async function CalendarResults({
  period,
  today,
  reportOnly,
}: {
  period: CalendarPeriod;
  today: string;
  reportOnly: boolean;
}) {
  let items: CalendarItem[];
  try {
    const query = new URLSearchParams({ from: period.from, to: period.to });
    ({ items } = await apiGet<{ items: CalendarItem[] }>(`/api/calendar?${query}`));
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 403) redirect("/forbidden");
    if (error instanceof ApiRequestError && error.status === 401) redirect("/login");
    return (
      <Alert variant="error" role="alert" title="Could not load the calendar">
        Refresh the page to try again.
      </Alert>
    );
  }
  return <CalendarSchedule period={period} today={today} items={items} reportOnly={reportOnly} />;
}

export async function CalendarPage({
  searchParams,
  reportOnly = false,
}: {
  searchParams: Promise<CalendarQuery>;
  reportOnly?: boolean;
}) {
  const { user } = await requireServerSession();
  if (user.role !== "partnership" && (reportOnly || user.role !== "ops")) redirect("/forbidden");

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: process.env.APP_TIME_ZONE || "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const period = calendarPeriod(await searchParams, today, reportOnly);

  return (
    <>
      <PageHeader
        title={reportOnly ? "Report calendar" : "Calendar"}
        description={reportOnly ? "Donor report deadlines and grant instalments." : undefined}
      />
      <CalendarControls period={period} reportOnly={reportOnly} />
      <Suspense
        key={`${period.from}/${period.to}`}
        fallback={<LoadingRegion label="Loading calendar events" navigation><CalendarSkeleton days={period.days.length} /></LoadingRegion>}
      >
        <CalendarResults period={period} today={today} reportOnly={reportOnly} />
      </Suspense>
    </>
  );
}
