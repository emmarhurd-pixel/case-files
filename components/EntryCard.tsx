"use client";

import { memo, useState } from "react";
import { Handle, Position, useReactFlow, type NodeProps, type Node } from "@xyflow/react";
import type { Entry } from "@/lib/types";

export type EntryNode = Node<{ entry: Entry }, "entry">;

const KIND_LABEL: Record<Entry["type"], string> = {
  note: "Note",
  source: "Source",
  image: "Photo",
  pdf: "Document",
};

// How much of a note shows on the board before "more" appears
const PREVIEW_CHARS = 85; // about 4 lines on a 210px card
const PREVIEW_LINES = 4;

// Expanded cards sit above the other cards (but still under the strings)
const EXPANDED_Z = 1000;

// A stable little tilt per card so the board looks hand-pinned
function tiltFor(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) | 0;
  return ((Math.abs(h) % 7) - 3) * 0.8; // -2.4deg .. 2.4deg
}

// Shortens text to a few lines / characters, cutting at a word boundary
function preview(text: string): { short: string; cut: boolean } {
  let short = text.split("\n").slice(0, PREVIEW_LINES).join("\n");
  if (short.length > PREVIEW_CHARS) {
    const lastSpace = short.lastIndexOf(" ", PREVIEW_CHARS);
    short = short.slice(0, lastSpace > PREVIEW_CHARS * 0.6 ? lastSpace : PREVIEW_CHARS);
  }
  short = short.trimEnd();
  return { short, cut: short.length < text.trimEnd().length };
}

function EntryCard({ id, data }: NodeProps<EntryNode>) {
  const { entry } = data;
  const { updateNode } = useReactFlow();
  // Stays open until the user closes it, so several cards can be open at once
  const [expanded, setExpanded] = useState(false);

  const { short, cut } = preview(entry.body);

  function toggle(e: React.MouseEvent) {
    e.stopPropagation(); // don't open the edit panel
    const next = !expanded;
    setExpanded(next);
    updateNode(id, { zIndex: next ? EXPANDED_Z : 0 });
  }

  return (
    <div
      className={`entry-card ${entry.type} ${expanded ? "expanded" : ""}`}
      style={{ transform: `rotate(${tiltFor(entry.id)}deg)` }}
    >
      {/* Two handles stacked under one push pin: the board uses loose
          connections, so a string can start or end at any pin. */}
      <Handle type="target" position={Position.Top} className="pin" />
      <Handle type="source" position={Position.Top} className="pin" />

      <span className="kind">{KIND_LABEL[entry.type]}</span>
      <h3>{entry.title}</h3>
      <div className="card-body">
        {entry.type === "source" && entry.url && <p className="url">{entry.url}</p>}
        {entry.body && !expanded && (
          <p>
            {cut ? `${short}…` : entry.body}
            {cut && (
              <>
                {" "}
                <button className="more nodrag" onClick={toggle}>more</button>
              </>
            )}
          </p>
        )}
        {entry.body && expanded && (
          <>
            {/* nowheel: scrolling inside a long open card scrolls the text, not the board */}
            <p className="nowheel">{entry.body}</p>
            <button className="more less nodrag" onClick={toggle}>show less</button>
          </>
        )}
      </div>
    </div>
  );
}

export default memo(EntryCard);
