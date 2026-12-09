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
          <h2 className="text-xs font-semibold text-muted-foreground">{label}</h2>
          <ul className="space-y-3">
            {items.map((item) => {
              const unread = item.readAt === null;
              const href = notificationHref(item.href);
              const content = (
                <>
                  <p className="flex items-start gap-2 text-sm font-semibold text-foreground">
                    {unread && (
                      <>
                        <span aria-hidden="true" className="mt-1.5 size-2 shrink-0 rounded-full bg-secondary" />
                        <span className="sr-only">Unread. </span>
                      </>
                    )}
                    <span className="min-w-0 [overflow-wrap:anywhere]">{item.title}</span>
                  </p>
                  {item.message && (
                    <p className="text-[13px] leading-[18px] text-muted-foreground [overflow-wrap:anywhere]">{item.message}</p>
                  )}
                  <time dateTime={item.createdAt} className="block text-xs tabular-nums text-muted-foreground">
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
                    unread ? "border-primary bg-primary-muted" : "border-border bg-background",
                  )}
                >
                  {href ? (
                    <Link
                      href={href}
                      prefetch={false}
                      className="min-w-0 grow space-y-1 rounded-lg p-3 hover:bg-primary-muted hover:underline"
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
                      className="m-1 size-11 shrink-0 text-secondary hover:bg-info-muted hover:text-primary aria-disabled:opacity-50"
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
