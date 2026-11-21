"use client";

import { memo, useContext, useState } from "react";
import { Handle, Position, useReactFlow, type NodeProps, type Node } from "@xyflow/react";
import type { Entry } from "@/lib/types";
import { fileUrl } from "@/lib/storage";
import { BoardContext } from "./boardContext";
import { stripRefs } from "@/lib/references";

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

// Original file name, without the random id added on upload
const fileNameOf = (path: string) => path.split("/").pop()?.replace(/^[0-9a-f-]{36}-/, "") ?? "";

function EntryCard({ id, data }: NodeProps<EntryNode>) {
  const { entry } = data;
  const { updateNode } = useReactFlow();
  const { view } = useContext(BoardContext);
  // Stays open until the user closes it, so several cards can be open at once
  const [expanded, setExpanded] = useState(false);

  // [[References]] show as plain titles on the card (they're links in the report)
  const text = stripRefs(entry.body);
  const { short, cut } = preview(text);

  function toggle(e: React.MouseEvent) {
    e.stopPropagation(); // don't open the edit panel
    const next = !expanded;
    setExpanded(next);
    updateNode(id, { zIndex: next ? EXPANDED_Z : 0 });
  }

  function openViewer(e: React.MouseEvent) {
    e.stopPropagation();
    view(entry);
  }

  const notes = entry.body && (
    <div className="card-body">
      {!expanded && (
        <p>
          {cut ? `${short}…` : text}
          {cut && (
            <>
              {" "}
              <button className="more nodrag" onClick={toggle}>more</button>
            </>
          )}
        </p>
      )}
      {expanded && (
        <>
          {/* nowheel: scrolling inside a long open card scrolls the text, not the board */}
          <p className="nowheel">{text}</p>
          <button className="more less nodrag" onClick={toggle}>show less</button>
        </>
      )}
    </div>
  );

  return (
    <div
      // "kind-" prefix matters: React Flow uses plain "source" / "target" classes
      // to find pins, so a card with class "source" was mistaken for a giant pin
      className={`entry-card kind-${entry.type} ${expanded ? "expanded" : ""}`}
      style={{ transform: `rotate(${tiltFor(entry.id)}deg)` }}
    >
      {/* Two handles stacked under one push pin: the board uses loose
          connections, so a string can start or end at any pin. */}
      <Handle type="target" position={Position.Top} className="pin" />
      <Handle type="source" position={Position.Top} className="pin" />

      {entry.type === "image" && entry.file_path ? (
        // Polaroid: photo on top, title written on the strip below
        <>
          <div className="photo">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={fileUrl(entry.file_path)} alt={entry.title} draggable={false} loading="lazy" />
          </div>
          <h3 className="caption">{entry.title}</h3>
          {notes}
          <button className="more view nodrag" onClick={openViewer}>enlarge</button>
        </>
      ) : entry.type === "pdf" && entry.file_path ? (
        // Stapled document: typed header, faint lines of "text", the file name
        <>
          <span className="kind">{KIND_LABEL.pdf}</span>
          <h3>{entry.title}</h3>
          <div className="doc-lines" aria-hidden>
            <span /><span /><span /><span />
          </div>
          <p className="file-name">{fileNameOf(entry.file_path)}</p>
          {notes}
          <button className="more view nodrag" onClick={openViewer}>read document</button>
        </>
      ) : (
        <>
          <span className="kind">{KIND_LABEL[entry.type]}</span>
          <h3>{entry.title}</h3>
          {entry.type === "source" && entry.url && (
            <div className="card-body"><p className="url">{entry.url}</p></div>
          )}
          {notes}
          {entry.type === "note" && !entry.body && <div className="card-body" />}
        </>
      )}
    </div>
  );
}

export default memo(EntryCard);
