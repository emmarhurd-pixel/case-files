"use client";

import { memo } from "react";
import { Handle, Position, type NodeProps, type Node } from "@xyflow/react";
import type { Entry } from "@/lib/types";

export type EntryNode = Node<{ entry: Entry }, "entry">;

const KIND_LABEL: Record<Entry["type"], string> = {
  note: "Note",
  source: "Source",
  image: "Photo",
  pdf: "Document",
};

// A stable little tilt per card so the board looks hand-pinned
function tiltFor(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) | 0;
  return ((Math.abs(h) % 7) - 3) * 0.8; // -2.4deg .. 2.4deg
}

function EntryCard({ data }: NodeProps<EntryNode>) {
  const { entry } = data;
  return (
    <div className={`entry-card ${entry.type}`} style={{ transform: `rotate(${tiltFor(entry.id)}deg)` }}>
      {/* Two handles stacked under one push pin: the board uses loose
          connections, so a string can start or end at any pin. */}
      <Handle type="target" position={Position.Top} className="pin" />
      <Handle type="source" position={Position.Top} className="pin" />

      <span className="kind">{KIND_LABEL[entry.type]}</span>
      <h3>{entry.title}</h3>
      <div className="card-body">
        {entry.type === "source" && entry.url && <p className="url">{entry.url}</p>}
        {entry.body && <p>{entry.body}</p>}
      </div>
    </div>
  );
}

export default memo(EntryCard);
