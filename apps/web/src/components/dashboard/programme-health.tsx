import Link from "next/link";
import { PROJECT_HEALTH, PROJECT_HEALTH_LABELS, type ProgrammeHealth as ProgrammeHealthGroup } from "@nirman/shared";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function ProgrammeHealth({ groups }: { groups: ProgrammeHealthGroup[] }) {
  if (groups.length === 0) return null;

  return (
    <Card>
      <CardHeader><CardTitle>Health by programme</CardTitle></CardHeader>
      <CardContent>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {groups.map(({ programme, healthCounts }) => (
            <li key={programme?.id ?? ""} className="min-w-0 rounded-lg border border-slate-200 p-3">
              <h3 className="break-words text-sm font-semibold text-slate-900">
                {programme ? (
                  <Link href={`/projects?${new URLSearchParams({ programId: programme.id })}`} className="text-indigo-700 hover:underline">
                    {programme.name}
                  </Link>
                ) : "No programme"}
              </h3>
              <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                {PROJECT_HEALTH.map((health) => (
                  <div key={health} className="flex flex-wrap items-baseline justify-between gap-x-1">
                    <dt className="text-slate-600">{PROJECT_HEALTH_LABELS[health]}</dt>
                    <dd className="font-semibold tabular-nums text-slate-900">{healthCounts[health]}</dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
