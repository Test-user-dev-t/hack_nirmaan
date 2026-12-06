import { redirect } from "next/navigation";
import { BadgeCheck, FileBarChart, ShieldCheck } from "lucide-react";
import { getServerSession } from "@/lib/session";
import { LoginForm } from "@/components/login-form";

const POINTS = [
  { icon: BadgeCheck, title: "Verified progress", text: "Field updates are reviewed before they count." },
  { icon: FileBarChart, title: "Donor-ready reports", text: "PDF and Excel built from approved data only." },
  { icon: ShieldCheck, title: "Full audit trail", text: "Nothing is overwritten; every change is recorded." },
];

/** Public sign-in route; redirects signed-in users to /dashboard. */
export default async function LoginPage() {
  const session = await getServerSession();
  if (session) redirect("/dashboard");

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <section className="relative hidden overflow-hidden bg-slate-900 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-indigo-600/30 blur-3xl" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-40 -left-20 h-96 w-96 rounded-full bg-violet-600/20 blur-3xl" aria-hidden="true" />
        <div className="relative flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 font-bold" aria-hidden="true">N</span>
          <span className="text-lg font-semibold">Nirmaan CSR Tracker</span>
        </div>
        <div className="relative max-w-md space-y-8">
          <div className="space-y-3">
            <p className="text-3xl font-semibold leading-tight tracking-tight">From field activity to a donor report you can trust.</p>
            <p className="text-slate-300">Commitments, progress, evidence, verification and reporting for every CSR project, in one place.</p>
          </div>
          <ul className="space-y-5">
            {POINTS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/10" aria-hidden="true">
                  <Icon className="h-5 w-5 text-indigo-300" />
                </span>
                <span>
                  <span className="block font-medium">{title}</span>
                  <span className="block text-sm text-slate-400">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-slate-400">Nirmaan · CSR programme management</p>
      </section>
      <main className="flex items-center justify-center px-4 py-12 sm:px-8">
        <LoginForm />
      </main>
    </div>
  );
}
