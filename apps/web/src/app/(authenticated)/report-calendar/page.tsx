import { CalendarPage } from "@/components/calendar/calendar-page";
import type { CalendarQuery } from "@/components/calendar/calendar-dates";

export default function Page({ searchParams }: { searchParams: Promise<CalendarQuery> }) {
  return <CalendarPage searchParams={searchParams} reportOnly />;
}
