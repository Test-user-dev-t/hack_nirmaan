import { FieldSubmit } from "@/components/field/field-submit";
import { requireServerSession } from "@/lib/session";

export default async function SubmitPage({
  searchParams,
}: {
  searchParams: Promise<{ correct?: string | string[]; activity?: string | string[] }>;
}) {
  const [{ user }, params] = await Promise.all([requireServerSession(), searchParams]);
  return (
    <FieldSubmit userId={user.id}
      correctionId={typeof params.correct === "string" ? params.correct : undefined}
      activityId={typeof params.activity === "string" ? params.activity : undefined} />
  );
}
