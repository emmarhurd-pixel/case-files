import Link from "next/link";

// Switches between the two views of the same case
export default function CaseTabs({ caseId, active }: { caseId: string; active: "board" | "report" }) {
  return (
    <nav className="case-tabs">
      <Link href={`/case/${caseId}`} className={active === "board" ? "active" : undefined}>
        Corkboard
      </Link>
      <Link href={`/case/${caseId}/report`} className={active === "report" ? "active" : undefined}>
        Case Report
      </Link>
    </nav>
  );
}
