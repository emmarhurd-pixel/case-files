"use client";

import { useState, type RefObject } from "react";
import Link from "next/link";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { CaseFile } from "@/lib/types";
import RenameField from "@/components/RenameField";

// What a folder looks like (also used for the copy that follows the cursor
// while dragging). Kept separate from the dragging logic below.
export function FolderFace({ file, small }: { file: CaseFile; small?: boolean }) {
  return (
    <div className={`folder ${small ? "small" : ""}`}>
      <span className="label">{file.title}</span>
      <span className="stamp">OPEN</span>
    </div>
  );
}

// A case file you can drag between the desk and the crates.
// `place` is where it currently sits: on the desk, or inside an open crate.
export default function Folder({
  file,
  place,
  crateLabel,
  justDragged,
  onRename,
  onShred,
  onFileAway,
  onPullOut,
}: {
  file: CaseFile;
  place: "desk" | "crate";
  crateLabel?: string; // the crate a desk file goes back to, if it has one
  justDragged: RefObject<boolean>;
  onRename: (title: string) => void;
  onShred: () => void;
  onFileAway?: () => void;
  onPullOut?: () => void;
}) {
  const [renaming, setRenaming] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: `file:${file.id}`,
    disabled: renaming || confirming, // typing or deciding shouldn't start a drag
  });

  return (
    <div
      ref={setNodeRef}
      className={`folder-slot ${isDragging ? "dragging" : ""}`}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...attributes}
      // Dragging pauses while renaming or confirming, but the buttons inside
      // must not be announced as disabled to screen readers
      aria-disabled={undefined}
      {...listeners}
    >
      <div className={`folder-wrap ${place === "crate" ? "small" : ""}`}>
        {renaming ? (
          // While renaming, the folder isn't a link, so clicking the box doesn't open the case
          <div className={`folder ${place === "crate" ? "small" : ""}`}>
            <RenameField
              initial={file.title}
              className="label"
              onSave={(t) => {
                setRenaming(false);
                onRename(t);
              }}
              onCancel={() => setRenaming(false)}
            />
            <span className="stamp">OPEN</span>
          </div>
        ) : (
          <Link
            href={`/case/${file.id}`}
            className={`folder ${place === "crate" ? "small" : ""}`}
            draggable={false}
            // A drag that ends on the folder shouldn't also open the case
            onClick={(e) => justDragged.current && e.preventDefault()}
          >
            <span className="label">{file.title}</span>
            <span className="stamp">OPEN</span>
          </Link>
        )}

        {confirming ? (
          <div className="shred-confirm">
            <p>Shred this case? Every card and string inside goes with it.</p>
            <div className="actions">
              <button className="danger" onClick={onShred}>Shred</button>
              <button onClick={() => setConfirming(false)}>Keep</button>
            </div>
          </div>
        ) : (
          !renaming && (
            <div className="folder-tools">
              {place === "desk" && onFileAway && (
                <button
                  onClick={onFileAway}
                  title={crateLabel ? `Back into "${crateLabel}"` : "Put it in a crate"}
                >
                  File away
                </button>
              )}
              {place === "crate" && onPullOut && (
                <button onClick={onPullOut} title="Put it on the desk">
                  Pull out
                </button>
              )}
              <button title="Rename this case" onClick={() => setRenaming(true)}>
                Rename
              </button>
              <button className="shred" title="Delete this case" onClick={() => setConfirming(true)}>
                Shred
              </button>
            </div>
          )
        )}
      </div>
    </div>
  );
}
