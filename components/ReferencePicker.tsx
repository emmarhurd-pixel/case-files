"use client";

import type { Entry } from "@/lib/types";
import { byReportOrder, refTo } from "@/lib/references";

// A dropdown listing the other sections in the case. Picking one hands back
// its [[Title]] reference text, ready to insert into a note.
export default function ReferencePicker({
  entries,
  exclude,
  onPick,
}: {
  entries: Entry[];
  exclude?: string; // the entry being edited, so it can't reference itself
  onPick: (refText: string) => void;
}) {
  const others = entries.filter((e) => e.id !== exclude).sort(byReportOrder);
  if (others.length === 0) return null;

  return (
    <select
      className="ref-picker"
      value=""
      onChange={(e) => {
        const target = others.find((o) => o.id === e.target.value);
        if (target) onPick(refTo(target.title));
      }}
    >
      <option value="">+ Insert reference…</option>
      {others.map((o) => (
        <option key={o.id} value={o.id}>
          {o.title}
        </option>
      ))}
    </select>
  );
}
