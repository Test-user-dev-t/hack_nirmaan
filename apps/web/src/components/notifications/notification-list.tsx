import { Check } from "lucide-react";
import Link from "next/link";
import { PendingSpinner } from "@/components/feedback/pending-spinner";
import { Button } from "@/components/ui/button";
import type { NotificationItem } from "@/lib/api-types/notifications";
import { cn } from "@/lib/utils";
import { groupNotificationsByDay, notificationHref, notificationTime } from "./notification-display";

export function NotificationList({
  notifications,
  marking,
  pendingId,
  onRead,
}: {
  notifications: NotificationItem[];
  marking: boolean;
  pendingId?: string;
  onRead: (id: string, trigger: HTMLButtonElement) => void;
}) {
  return (
    <div className="space-y-4">
      {groupNotificationsByDay(notifications).map(({ day, label, items }) => (
        <section key={day} className="space-y-2">
          <h2 className="text-xs font-semibold text-[#4A524D]">{label}</h2>
          <ul className="space-y-3">
            {items.map((item) => {
              const unread = item.readAt === null;
              const href = notificationHref(item.href);
              const content = (
                <>
                  <p className="flex items-start gap-2 text-sm font-semibold text-[#1A1D1B]">
                    {unread && (
                      <>
                        <span aria-hidden="true" className="mt-1.5 size-2 shrink-0 rounded-full bg-[#126967]" />
                        <span className="sr-only">Unread. </span>
                      </>
                    )}
                    <span className="min-w-0 [overflow-wrap:anywhere]">{item.title}</span>
                  </p>
                  {item.message && (
                    <p className="text-[13px] leading-[18px] text-[#4A524D] [overflow-wrap:anywhere]">{item.message}</p>
                  )}
                  <time dateTime={item.createdAt} className="block text-xs tabular-nums text-[#4A524D]">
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
                    unread ? "border-[#003629]/20 bg-[#1B4D3E]/10" : "border-[#D5D3C9] bg-[#FAF9F6]",
                  )}
                >
                  {href ? (
                    <Link
                      href={href}
                      prefetch={false}
                      className="min-w-0 grow space-y-1 rounded-lg p-3 hover:bg-[#1B4D3E]/5 hover:underline"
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
                      className="m-1 size-11 shrink-0 text-[#126967] hover:bg-[#E0F2F1] hover:text-[#003629] aria-disabled:opacity-50 aria-busy:aria-disabled:opacity-100"
                      aria-label={`Mark as read: ${item.title}`}
                      aria-disabled={marking}
                      aria-busy={pendingId === item.id || undefined}
                      title="Mark as read"
                      onClick={(event) => onRead(item.id, event.currentTarget)}
                    >
                      {pendingId === item.id ? <PendingSpinner /> : <Check aria-hidden="true" />}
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
