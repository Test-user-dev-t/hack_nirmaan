import { redirect } from "next/navigation";
import { ClipboardCheck, FileCheck2, MapPin } from "lucide-react";
import { homePathFor } from "@nirman/shared";
import { NirmaanLogo } from "@/components/brand/logo";
import { LoginForm } from "@/components/login-form";
import { Card } from "@/components/ui/card";
import { getServerSession } from "@/lib/session";

const WORKFLOWS = [
  { icon: MapPin, label: "Record progress at schools and centres" },
  { icon: ClipboardCheck, label: "Check updates and spending" },
  { icon: FileCheck2, label: "Share verified results with funders" },
];

export default async function LoginPage() {
  const session = await getServerSession();
  if (session) redirect(homePathFor(session.user.role));

  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className="hidden flex-col justify-between gap-16 bg-indigo-950 px-12 py-10 text-white lg:flex xl:px-16">
        <NirmaanLogo size="lg" />
        <div className="space-y-6">
          <p className="max-w-sm text-4xl font-semibold leading-tight tracking-tight">Keep projects and funder commitments on track</p>
          <ul className="space-y-4 border-t border-white/20 pt-6">
            {WORKFLOWS.map(({ icon: Icon, label }) => (
              <li key={label} className="flex items-center gap-3 text-sm text-blue-100">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-white/10">
                  <Icon className="size-4 text-blue-200" aria-hidden="true" />
                </span>
                {label}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-sm text-blue-200">Nirmaan Organization</p>
      </div>
      <main className="flex items-center justify-center px-4 py-8 sm:px-8">
        <Card className="w-full max-w-md px-5 py-7 sm:px-8 sm:py-9">
          <LoginForm />
        </Card>
      </main>
    </div>
  );
}
