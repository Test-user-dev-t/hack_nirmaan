import { FieldUpdateDetail } from "@/components/field/field-updates";

export default async function UpdatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <FieldUpdateDetail key={id} id={id} />;
}
