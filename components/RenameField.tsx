"use client";

import { useRef, useState } from "react";

// A text box for renaming. Enter or clicking away saves, Escape cancels.
// Blank or unchanged names are treated as a cancel.
export default function RenameField({
  initial,
  className,
  onSave,
  onCancel,
}: {
  initial: string;
  className?: string;
  onSave: (name: string) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const done = useRef(false); // stops a save and a cancel from both happening

  function finish() {
    if (done.current) return;
    done.current = true;
    const name = draft.trim();
    if (!name || name === initial) onCancel();
    else onSave(name);
  }

  return (
    <input
      className={`rename-field ${className ?? ""}`}
      value={draft}
      autoFocus
      maxLength={120}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={finish}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur(); // blur runs finish()
        if (e.key === "Escape") {
          done.current = true;
          onCancel();
        }
      }}
    />
  );
}
