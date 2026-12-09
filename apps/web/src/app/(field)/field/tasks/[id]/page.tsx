import { FieldTaskDetail } from "@/components/field/field-details";

export default async function TaskPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <FieldTaskDetail id={id} />;
}
