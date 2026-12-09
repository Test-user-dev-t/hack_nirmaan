import { Check } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { NotificationItem } from "@/lib/api-types/notifications";
import { cn } from "@/lib/utils";
import { groupNotificationsByDay, notificationHref, notificationTime } from "./notification-display";

export function NotificationList({
  notifications,
  marking,
  onRead,
}: {
  notifications: NotificationItem[];
  marking: boolean;
  onRead: (id: string, trigger: HTMLButtonElement) => void;
}) {
  return (
    <div className="space-y-4">
      {groupNotificationsByDay(notifications).map(({ day, label, items }) => (
        <section key={day} className="space-y-2">
          <h2 className="text-xs font-semibold text-[#415c7c]">{label}</h2>
          <ul className="space-y-3">
            {items.map((item) => {
              const unread = item.readAt === null;
              const href = notificationHref(item.href);
              const content = (
                <>
                  <p className="flex items-start gap-2 text-sm font-semibold text-[#001832]">
                    {unread && (
                      <>
                        <span aria-hidden="true" className="mt-1.5 size-2 shrink-0 rounded-full bg-[#003c7a]" />
                        <span className="sr-only">Unread. </span>
                      </>
                    )}
                    <span className="min-w-0 [overflow-wrap:anywhere]">{item.title}</span>
                  </p>
                  {item.body && (
                    <p className="text-[13px] leading-[18px] text-[#415c7c] [overflow-wrap:anywhere]">{item.body}</p>
                  )}
                  <time dateTime={item.createdAt} className="block text-xs tabular-nums text-[#415c7c]">
                    {notificationTime.format(new Date(item.createdAt)).toUpperCase()}
                  </time>
                </>
              );

              return (
                <li
                  key={item.id}
                  tabIndex={-1}
                  className={cn(
                    "flex items-start rounded-lg border",
                    unread ? "border-[#003c7a]/20 bg-[#002f60]/10" : "border-[#cad7e5] bg-[#f5f8fc]",
                  )}
                >
                  {href ? (
                    <Link
                      href={href}
                      prefetch={false}
                      className="min-w-0 grow space-y-1 rounded-lg p-3 hover:bg-[#002f60]/5 hover:underline"
                    >
                      {content}
                    </Link>
                  ) : (
                    <div className="min-w-0 grow space-y-1 p-3">{content}</div>
                  )}
                  {unread && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="m-1 size-11 shrink-0 text-[#003c7a] hover:bg-[#e6eff9] hover:text-[#003c7a] aria-disabled:opacity-50"
                      aria-label={`Mark as read: ${item.title}`}
                      aria-disabled={marking}
                      title="Mark as read"
                      onClick={(event) => onRead(item.id, event.currentTarget)}
                    >
                      <Check aria-hidden="true" />
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
