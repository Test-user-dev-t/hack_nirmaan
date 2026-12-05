import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/session";

/** Root route forwards users to their dashboard or the sign-in screen. */
export default async function HomePage() {
  const session = await getServerSession();
  if (session) {
    redirect("/dashboard");
  }
  redirect("/login");
}
