"use client";

import { useEffect } from "react";
import type { Entry } from "@/lib/types";
import { fileUrl } from "@/lib/storage";

// Full-screen look at a photo, or a PDF read right inside the app.
// Used by both the corkboard and the case report.
export default function EvidenceViewer({ entry, onClose }: { entry: Entry; onClose: () => void }) {
  // Esc closes the viewer
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (!entry.file_path) return null;
  const url = fileUrl(entry.file_path);
  return (
    <div className="viewer" onClick={onClose}>
      <div className={`viewer-frame ${entry.type}`} onClick={(e) => e.stopPropagation()}>
        <div className="viewer-bar">
          <h3>{entry.title}</h3>
          <a href={url} target="_blank" rel="noreferrer">Open in new tab</a>
          <button onClick={onClose}>Close</button>
        </div>
        {entry.type === "image" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt={entry.title} />
        ) : (
          <iframe src={url} title={entry.title} />
        )}
      </div>
    </div>
  );
}
