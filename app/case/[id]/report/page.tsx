"use client";

import { useParams } from "next/navigation";
import Report from "@/components/Report";

export default function CaseReportPage() {
  const { id } = useParams<{ id: string }>();
  return <Report caseId={id} />;
}
