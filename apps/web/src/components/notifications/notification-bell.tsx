"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { listNotifications, NOTIFICATIONS_CHANGED } from "./notification-api";

export function NotificationBell() {
  const pathname = usePathname();
  const [hasUnread, setHasUnread] = useState(false);

  useEffect(() => {
    let request = 0;
    function refresh() {
      const current = ++request;
      listNotifications().then(
        ({ notifications }) => {
          if (current === request) setHasUnread(notifications.some((item) => item.readAt === null));
        },
        () => {
          if (current === request) setHasUnread(false);
        },
      );
    }

    refresh();
    window.addEventListener(NOTIFICATIONS_CHANGED, refresh);
    window.addEventListener("focus", refresh);
    return () => {
      request += 1;
      window.removeEventListener(NOTIFICATIONS_CHANGED, refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [pathname]);

  return (
    <Link
      href="/notifications"
      aria-label={hasUnread ? "Notifications, unread items" : "Notifications"}
      aria-current={pathname === "/notifications" ? "page" : undefined}
      className={buttonVariants({
        variant: "outline",
        size: "icon",
        className: "relative size-11 shrink-0 border-border text-muted-foreground shadow-none hover:bg-muted",
      })}
    >
      <Bell aria-hidden="true" />
      {hasUnread && <span aria-hidden="true" className="absolute top-2 right-2 size-2 rounded-full bg-destructive" />}
    </Link>
  );
}
