import { FieldActivityDetail } from "@/components/field/field-details";

export default async function ActivityPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <FieldActivityDetail id={id} />;
}
