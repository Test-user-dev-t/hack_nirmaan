"use client";

import { DonorLoadError } from "@/components/donor/load-error";

export default function DonorReportsError() {
  return <DonorLoadError heading="Issued donor reports" message="Issued reports are currently unavailable" />;
}
