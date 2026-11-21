"use client";

import { useState, type RefObject } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { CaseFile, Crate } from "@/lib/types";
import RenameField from "@/components/RenameField";

// What a crate looks like: a cardboard archive box with a strip of label
// tape, and the tabs of the folders inside peeking out the top.
export function CrateFace({
  crate,
  files,
  open,
  over,
  renaming,
  onRename,
  onCancelRename,
}: {
  crate: Crate;
  files: CaseFile[];
  open?: boolean;
  over?: boolean; // a folder is being dragged over it
  renaming?: boolean;
  onRename?: (label: string) => void;
  onCancelRename?: () => void;
}) {
  return (
    <div className={`crate ${open ? "open" : ""} ${over ? "over" : ""}`}>
      <div className="crate-tabs" aria-hidden>
        {files.slice(0, 5).map((f, i) => (
          <span key={f.id} className="crate-tab" style={{ left: `${10 + i * 34}px` }}>
            {f.title}
          </span>
        ))}
      </div>
      <div className="crate-box">
        <span className="crate-handle" aria-hidden />
        {renaming && onRename && onCancelRename ? (
          <RenameField initial={crate.label} className="crate-label" onSave={onRename} onCancel={onCancelRename} />
        ) : (
          <span className="crate-label">{crate.label}</span>
        )}
        <span className="crate-count">
          {files.length === 0 ? "Empty" : `${files.length} file${files.length === 1 ? "" : "s"}`}
        </span>
      </div>
    </div>
  );
}

// A crate on the shelf: drag to rearrange, drop folders on it to file them,
// click to open it and flip through what's inside.
export default function CrateBox({
  crate,
  files,
  open,
  justDragged,
  draggingFile,
  onToggle,
  onRename,
  onRemove,
}: {
  crate: Crate;
  files: CaseFile[];
  open: boolean;
  justDragged: RefObject<boolean>;
  draggingFile: boolean;
  onToggle: () => void;
  onRename: (label: string) => void;
  onRemove: () => void;
}) {
  const [renaming, setRenaming] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging, isOver } = useSortable({
    id: `crate:${crate.id}`,
    disabled: renaming || confirming,
  });

  return (
    <div
      ref={setNodeRef}
      className={`crate-slot ${isDragging ? "dragging" : ""}`}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...attributes}
      // Dragging pauses while renaming or confirming, but the buttons inside
      // must not be announced as disabled to screen readers
      aria-disabled={undefined}
      {...listeners}
    >
      <div
        className="crate-click"
        role="button"
        tabIndex={-1}
        onClick={() => !justDragged.current && !renaming && !confirming && onToggle()}
      >
        <CrateFace
          crate={crate}
          files={files}
          open={open}
          over={isOver && draggingFile}
          renaming={renaming}
          onRename={(label) => {
            setRenaming(false);
            onRename(label);
          }}
          onCancelRename={() => setRenaming(false)}
        />
      </div>

      {confirming ? (
        <div className="shred-confirm crate-confirm">
          <p>
            Throw out this crate?{" "}
            {files.length > 0 ? `Its ${files.length} file${files.length === 1 ? "" : "s"} go back on the desk.` : "It's empty."}
          </p>
          <div className="actions">
            <button className="danger" onClick={onRemove}>Throw out</button>
            <button onClick={() => setConfirming(false)}>Keep</button>
          </div>
        </div>
      ) : (
        !renaming && (
          <div className="folder-tools crate-tools">
            <button onClick={() => setRenaming(true)}>Relabel</button>
            <button className="shred" onClick={() => setConfirming(true)}>Throw out</button>
          </div>
        )
      )}
    </div>
  );
}
