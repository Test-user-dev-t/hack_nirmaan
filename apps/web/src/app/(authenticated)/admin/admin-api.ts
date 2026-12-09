import { redirect } from "next/navigation";
import { apiGet } from "@/lib/api-server";
import { ApiRequestError } from "@/lib/api-error";

export async function getAdminData<T>(path: string): Promise<T> {
  try {
    return await apiGet<T>(path);
  } catch (error) {
    if (error instanceof ApiRequestError) {
      if (error.status === 401) redirect("/login");
      if (error.status === 403) redirect("/forbidden");
    }
    throw error;
  }
}
