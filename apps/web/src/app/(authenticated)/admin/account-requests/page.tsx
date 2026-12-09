import { RequestPage, type RequestPageProps } from "../request-page";

export default function AccountRequestsPage(props: RequestPageProps) {
  return <RequestPage kind="account-requests" {...props} />;
}
