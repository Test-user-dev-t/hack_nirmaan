import { z } from "zod";

export const notificationListSchema = z.object({
  notifications: z.array(z.object({
    id: z.string().min(1),
    title: z.string().min(1),
    body: z.string(),
    createdAt: z.iso.datetime({ offset: true }),
    readAt: z.iso.datetime({ offset: true }).nullable(),
    href: z.string().nullable(),
  })),
});

export type NotificationList = z.infer<typeof notificationListSchema>;
export type NotificationItem = NotificationList["notifications"][number];
