import { redirect } from "next/navigation";
import { ApiRequestError } from "@/lib/api-error";
import { requireServerSession } from "@/lib/session";

export async function requireOperations() {
  const { user } = await requireServerSession();
  if (user.role !== "ops") redirect("/forbidden");
  return user;
}

export type LoadResult<T> = { data: T; problem?: never } | { data?: never; problem: string };

export async function loadOperationsData<T>(request: Promise<T>, problem: string): Promise<LoadResult<T>> {
  try {
    return { data: await request };
  } catch (error) {
    if (error instanceof ApiRequestError) {
      if (error.status === 401) redirect("/login");
      if (error.status === 403) redirect("/forbidden");
      if (error.status === 400 || error.status === 409) return { problem: error.message };
    }
    return { problem };
  }
}
