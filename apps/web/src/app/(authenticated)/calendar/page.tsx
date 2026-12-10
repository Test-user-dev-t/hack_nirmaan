import { redirect } from "next/navigation";
import { homePathFor, isStaffRole } from "@nirman/shared";
import { CalendarWorkspace } from "@/components/calendar/calendar-workspace";
import { calendarEvents, type CalendarSchedule } from "@/components/calendar/calendar-events";
import { PageHeader } from "@/components/ui/page-header";
import { handleAccessError } from "@/lib/access";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

export default async function CalendarPage() {
  const { user } = await requireServerSession();
  if (!isStaffRole(user.role)) redirect(homePathFor(user.role));
  const schedule = await apiGet<CalendarSchedule>("/api/notifications/calendar").catch(handleAccessError);

  return (
    <>
      <PageHeader
        title="Schedule & Calendar"
        description="See what’s due across your projects and open the place to follow up."
      />
      <CalendarWorkspace
        events={calendarEvents(schedule)}
        projects={schedule.projects.map(({ id, code, name }) => ({ id, label: `${code} · ${name}` }))}
        today={schedule.today}
      />
    </>
  );
}
