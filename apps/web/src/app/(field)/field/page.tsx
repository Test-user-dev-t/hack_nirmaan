import { FieldHome } from "@/components/field/field-tasks";
import { requireServerSession } from "@/lib/session";

export default async function FieldPage() {
  const { user } = await requireServerSession();
  return <FieldHome name={user.name} />;
}
