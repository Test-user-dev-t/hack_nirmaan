import { z } from "zod";

// Provisional web contract until the notifications endpoints are published in OpenAPI.
export const notificationListSchema = z.object({
  notifications: z.array(z.object({
    id: z.string().min(1),
    title: z.string().min(1),
    message: z.string(),
    createdAt: z.iso.datetime({ offset: true }),
    readAt: z.iso.datetime({ offset: true }).nullable(),
    href: z.string().nullable(),
  })),
});

export type NotificationList = z.infer<typeof notificationListSchema>;
export type NotificationItem = NotificationList["notifications"][number];
