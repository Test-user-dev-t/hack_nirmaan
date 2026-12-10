import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";

export interface QueueProject {
  id: string;
  code: string;
  name: string;
  programTemplate: { id: string; name: string } | null;
}

export function QueueFilters({ projects, filters }: { projects: QueueProject[]; filters: URLSearchParams }) {
  const programmes = [...new Map(projects.flatMap(({ programTemplate }) =>
    programTemplate ? [[programTemplate.id, programTemplate] as const] : []
  )).values()].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <form action="/reviews" className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4">
      <div className="min-w-0 flex-1 basis-44 space-y-1">
        <Label htmlFor="review-search">Search review queue</Label>
        <Input id="review-search" name="q" type="search" placeholder="Project, code or person" defaultValue={filters.get("q") ?? ""} />
      </div>
      <div className="min-w-0 flex-1 basis-44 space-y-1">
        <Label htmlFor="review-project">Project</Label>
        <NativeSelect id="review-project" name="project" defaultValue={filters.get("project") ?? ""}>
          <option value="">All projects</option>
          {projects.map((project) => <option value={project.id} key={project.id}>{project.code} · {project.name}</option>)}
        </NativeSelect>
      </div>
      <div className="min-w-0 flex-1 basis-44 space-y-1">
        <Label htmlFor="review-programme">Programme</Label>
        <NativeSelect id="review-programme" name="programme" defaultValue={filters.get("programme") ?? ""}>
          <option value="">All programmes</option>
          {programmes.map((programme) => <option value={programme.id} key={programme.id}>{programme.name}</option>)}
        </NativeSelect>
      </div>
      <div className="min-w-0 flex-1 basis-40 space-y-1">
        <Label htmlFor="review-age">Time waiting</Label>
        <NativeSelect id="review-age" name="age" defaultValue={filters.get("age") ?? ""}>
          <option value="">Any time</option>
          <option value="recent">Less than 7 days</option>
          <option value="week">7 days or more</option>
          <option value="fortnight">14 days or more</option>
        </NativeSelect>
      </div>
      <Button type="submit">Apply filters</Button>
      {filters.size ? <Link href="/reviews" className={buttonVariants({ variant: "ghost" })}>Clear filters</Link> : null}
    </form>
  );
}
