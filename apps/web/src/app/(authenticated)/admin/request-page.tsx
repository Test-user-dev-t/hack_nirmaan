import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { RequestQueue } from "@/components/admin/request-queue";
import {
  REQUEST_LABELS,
  REQUEST_STATUSES,
  type AccountRequestDto,
  type ChangeRequestDto,
  type RequestStatus,
} from "@/components/admin/request-types";
import { ApiRequestError } from "@/lib/api-error";
import { getAdminData } from "./admin-api";

const pages = {
  "account-requests": {
    title: "Account requests",
    description: "Review field staff accounts requested by Operations.",
  },
  requests: {
    title: "Change requests",
    description: "View requests for funding, time extensions and resources.",
  },
};

export type RequestPageProps = { searchParams: Promise<{ status?: string | string[] }> };

export async function RequestPage({
  kind,
  searchParams,
}: RequestPageProps & { kind: keyof typeof pages }) {
  const query = await searchParams;
  const status: RequestStatus = REQUEST_STATUSES.find((item) => item === query.status) ?? "PENDING";
  let items: (AccountRequestDto | ChangeRequestDto)[] | null = null;

  try {
    ({ items } = await getAdminData<{ items: (AccountRequestDto | ChangeRequestDto)[] }>(
      `/api/${kind}?status=${status}`,
    ));
  } catch (error) {
    if (!(error instanceof ApiRequestError && error.status === 404)) throw error;
  }

  return (
    <>
      <PageHeader {...pages[kind]} />
      <nav aria-label="Request status" className="flex flex-wrap gap-2">
        {REQUEST_STATUSES.map((value) => (
          <Link
            key={value}
            href={`/admin/${kind}?status=${value}`}
            aria-current={value === status ? "page" : undefined}
            className={buttonVariants({ variant: value === status ? "default" : "outline" })}
          >
            {REQUEST_LABELS[value]}
          </Link>
        ))}
      </nav>
      {items ? <RequestQueue key={status} initialItems={items} status={status} canDecide={kind === "account-requests"} /> : (
        <Alert title="Request service unavailable" role="alert" variant="error">
          <p>Try again when the request service is available.</p>
          <a className={buttonVariants({ variant: "link" })} href={`/admin/${kind}?status=${status}`}>Try again</a>
        </Alert>
      )}
    </>
  );
}
