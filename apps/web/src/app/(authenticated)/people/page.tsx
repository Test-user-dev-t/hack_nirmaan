import type { PeopleDirectoryResponse, PeopleOptions } from "@nirman/shared";
import { PeopleWorkspace } from "@/components/people/people-workspace";
import { handleAccessError } from "@/lib/access";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

export const metadata = { title: "People" };

async function loadPeople(): Promise<[PeopleOptions, PeopleDirectoryResponse]> {
  try {
    return await Promise.all([
      apiGet<PeopleOptions>("/api/people"),
      apiGet<PeopleDirectoryResponse>("/api/people/directory?kind=staff&limit=25"),
    ]);
  } catch (error) {
    handleAccessError(error);
  }
}

export default async function PeoplePage() {
  const { user } = await requireServerSession();
  const [data, directory] = await loadPeople();
  return <PeopleWorkspace currentUserId={user.id} initialData={data} initialDirectory={directory} />;
}
