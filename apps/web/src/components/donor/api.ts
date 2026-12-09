import { redirect } from "next/navigation";
import { handleAccessError } from "@/lib/access";
import { ApiRequestError } from "@/lib/api-error";
import { apiGet } from "@/lib/api-server";

export async function donorGet<T>(path: `/api/donor/${string}`): Promise<T> {
  try {
    return await apiGet<T>(path);
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 401) redirect("/login");
    handleAccessError(error);
  }
}
