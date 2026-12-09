import { redirect } from "next/navigation";
import { homePathFor } from "@nirman/shared";
import { getServerSession } from "@/lib/session";

/** Root route forwards signed-in users to their role's home surface or /login. */
export default async function HomePage() {
  const session = await getServerSession();
  if (session) {
    redirect(homePathFor(session.user.role));
  }
  redirect("/login");
}
