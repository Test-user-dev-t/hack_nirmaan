import { RequestPage, type RequestPageProps } from "../request-page";

export default function ChangeRequestsPage(props: RequestPageProps) {
  return <RequestPage kind="requests" {...props} />;
}
