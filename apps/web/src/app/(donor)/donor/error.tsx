"use client";

import { DonorLoadError } from "@/components/donor/load-error";

export default function DonorError() {
  return <DonorLoadError heading="Donor portal" message="This page couldn’t load" />;
}
