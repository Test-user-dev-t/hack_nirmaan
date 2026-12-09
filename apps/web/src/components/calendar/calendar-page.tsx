import { Suspense } from "react";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { ApiRequestError } from "@/lib/api-error";
import { apiGet } from "@/lib/api-server";
import type { CalendarItem, CalendarKind } from "@nirman/shared";
import { requireServerSession } from "@/lib/session";
import { calendarPeriod, type CalendarPeriod, type CalendarQuery } from "./calendar-dates";
import { CalendarControls, CalendarSchedule, parseCalendarKind } from "./calendar-schedule";
import { Alert } from "@/components/ui/alert";

async function CalendarResults({
  period,
  today,
  type,
}: {
  period: CalendarPeriod;
  today: string;
  type: CalendarKind | undefined;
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
  return <CalendarSchedule period={period} today={today} items={items} type={type} />;
}

export async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<CalendarQuery>;
}) {
  const { user } = await requireServerSession();
  if (user.role !== "partnership" && user.role !== "ops") redirect("/forbidden");

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: process.env.APP_TIME_ZONE || "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const query = await searchParams;
  const period = calendarPeriod(query, today);
  const type = parseCalendarKind(query.type, user.role === "partnership");

  return (
    <>
      <PageHeader title="Calendar" />
      <CalendarControls period={period} type={type} showInstalments={user.role === "partnership"} />
      <Suspense
        key={`${period.from}/${period.to}/${type ?? "all"}`}
        fallback={<p role="status" className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">Loading calendar events…</p>}
      >
        <CalendarResults period={period} today={today} type={type} />
      </Suspense>
    </>
  );
}
