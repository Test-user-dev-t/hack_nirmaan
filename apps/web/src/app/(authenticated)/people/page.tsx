import type { PeopleOptions } from "@nirman/shared";
import { PeopleWorkspace } from "@/components/people/people-workspace";
import { handleAccessError } from "@/lib/access";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

export const metadata = { title: "People" };

async function loadPeople(): Promise<PeopleOptions> {
  try {
    return await apiGet<PeopleOptions>("/api/people");
  } catch (error) {
    handleAccessError(error);
  }
}

export default async function PeoplePage() {
  const { user } = await requireServerSession();
  const data = await loadPeople();
  return <PeopleWorkspace currentUserId={user.id} initialData={data} />;
}
