import { redirect } from "next/navigation";
import { homePathFor } from "@/components/layout/nav-items";
import { getServerSession } from "@/lib/session";

/** Root route forwards users to their role's landing page or the sign-in screen. */
export default async function HomePage() {
  const session = await getServerSession();
  if (session) {
    redirect(homePathFor(session.user.role));
  }
  redirect("/login");
}
