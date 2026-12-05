import { redirect } from "next/navigation";
import { getServerSession } from "@/modules/auth/session";
import { LoginForm } from "@/components/login-form";

/** Public sign-in route; redirects signed-in users to /dashboard. */
export default async function LoginPage() {
  const session = await getServerSession();
  if (session) {
    redirect("/dashboard");
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <LoginForm />
    </main>
  );
}
