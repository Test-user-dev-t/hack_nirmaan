import { redirect } from "next/navigation";

export default function Page() {
  redirect("/calendar?type=REPORT_DUE");
}
