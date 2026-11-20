"use client";

import { useParams } from "next/navigation";
import Board from "@/components/Board";

export default function CasePage() {
  const { id } = useParams<{ id: string }>();
  return <Board caseId={id} />;
}
