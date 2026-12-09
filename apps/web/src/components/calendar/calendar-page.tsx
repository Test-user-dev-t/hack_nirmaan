import { Suspense } from "react";
import { redirect } from "next/navigation";
import { hasRole, MANAGER_ROLES, REPORT_ROLES } from "@nirman/shared";
import { Alert } from "@/components/ui/alert";
import { PageHeader } from "@/components/ui/page-header";
import { ApiRequestError } from "@/lib/api-error";
import { apiGet } from "@/lib/api-server";
import type { CalendarItem } from "@/lib/api-types/calendar";
import { requireServerSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { calendarFilters, calendarPeriod, type CalendarFilters, type CalendarPeriod, type CalendarQuery } from "./calendar-dates";
import { CalendarControls, CalendarSchedule } from "./calendar-schedule";
import styles from "./calendar.module.css";

async function CalendarResults({
  period,
  today,
  filters,
  canStartReport,
  canSeeInstalments,
}: {
  period: CalendarPeriod;
  today: string;
  filters: CalendarFilters;
  canStartReport: boolean;
  canSeeInstalments: boolean;
}) {
  let items: CalendarItem[];
  try {
    const query = new URLSearchParams({ from: period.from, to: period.to });
    ({ items } = await apiGet<{ items: CalendarItem[] }>(`/api/calendar?${query}`));
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 403) redirect("/forbidden");
    if (error instanceof ApiRequestError && error.status === 401) redirect("/login");
    return (
      <Alert
        variant="error"
        role="alert"
        title="Could not load the calendar"
        className={styles.card}
      >
        Refresh the page to try again.
      </Alert>
    );
  }
  return (
    <CalendarSchedule
      period={period}
      today={today}
      items={items}
      filters={filters}
      canStartReport={canStartReport}
      canSeeInstalments={canSeeInstalments}
    />
  );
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
  const filters = calendarFilters(query);
  const canSeeInstalments = hasRole(user, MANAGER_ROLES);
  if (!canSeeInstalments && filters.type === "INSTALMENT") filters.type = undefined;

  return (
    <div className={cn(styles.calendar, "min-w-0 space-y-6")}>
      <PageHeader title={<span className="text-(--calendar-text)">Calendar</span>} />
      <CalendarControls period={period} filters={filters} />
      <Suspense
        key={`${period.from}/${period.to}`}
        fallback={<p role="status" className={cn(styles.card, "rounded-xl border p-5 text-sm")}>Loading calendar events…</p>}
      >
        <CalendarResults
          period={period}
          today={today}
          filters={filters}
          canStartReport={hasRole(user, REPORT_ROLES)}
          canSeeInstalments={canSeeInstalments}
        />
      </Suspense>
    </div>
  );
}
