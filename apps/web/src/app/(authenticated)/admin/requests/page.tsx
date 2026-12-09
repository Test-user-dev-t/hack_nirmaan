import { redirect } from "next/navigation";
import { changeRequestStatusSchema } from "@nirman/shared";
import type { RequestPageProps } from "../request-page";

export default async function ChangeRequestsPage({ searchParams }: RequestPageProps) {
  const status = changeRequestStatusSchema.safeParse((await searchParams).status);
  redirect(status.success ? `/requests?status=${status.data}` : "/requests");
}
