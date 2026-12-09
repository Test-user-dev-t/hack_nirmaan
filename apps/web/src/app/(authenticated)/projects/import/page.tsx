import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { requireServerSession } from "@/lib/session";
import { TrackerImportForm } from "./tracker-import-form";

export const metadata = { title: "Import workbook" };

export default async function WorkbookImportPage() {
  const { user } = await requireServerSession();
  if (user.role !== "partnership") redirect("/forbidden");

  return (
    <>
      <PageHeader
        eyebrow="Projects"
        title="Import workbook"
        description="Preview projects, line items and monthly notes from the operations tracker."
        actions={<Link href="/projects" className={buttonVariants({ variant: "outline" })}><ArrowLeft aria-hidden="true" /> Projects</Link>}
      />
      <TrackerImportForm />
    </>
  );
}
