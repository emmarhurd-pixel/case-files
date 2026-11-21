"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { supabase, supabaseConfigured } from "@/lib/supabase";
import type { Connection, Entry } from "@/lib/types";
import { fileUrl } from "@/lib/storage";
import {
  byReportOrder,
  insertAtCursor,
  pieces,
  referencedIds,
  renameReferences,
  resolve,
} from "@/lib/references";
import CaseTabs from "./CaseTabs";
import EvidenceViewer from "./EvidenceViewer";
import ReferencePicker from "./ReferencePicker";
import RenameField from "./RenameField";

const KIND_LABEL: Record<Entry["type"], string> = {
  note: "Note",
  source: "Source",
  image: "Photo",
  pdf: "Document",
};

// The case report: every card on the corkboard as a typed section, in order.
function ReportInner({ caseId }: { caseId: string }) {
  const db = supabase();
  const [title, setTitle] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [strings, setStrings] = useState<Connection[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [viewing, setViewing] = useState<Entry | null>(null);
  const [flash, setFlash] = useState<string | null>(null); // section just jumped to
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const [caseRes, entriesRes, connRes] = await Promise.all([
        db.from("case_files").select("title").eq("id", caseId).single(),
        db.from("entries").select("*").eq("case_file_id", caseId),
        db.from("connections").select("*").eq("case_file_id", caseId),
      ]);
      const err = caseRes.error || entriesRes.error || connRes.error;
      if (err) return setError(err.message);
      setTitle(caseRes.data.title);
      setEntries(entriesRes.data as Entry[]);
      setStrings(connRes.data as Connection[]);
      setLoaded(true);
    })();
  }, [caseId, db]);

  // The browser tab shows which case this is
  useEffect(() => {
    if (title) document.title = `${title} · Case Report · Case Files`;
  }, [title]);

  const ordered = useMemo(() => [...entries].sort(byReportOrder), [entries]);
  const number = (id: string) => ordered.findIndex((e) => e.id === id) + 1;

  // "Mentioned in": which sections link to each section
  const mentionedIn = useMemo(() => {
    const map = new Map<string, Entry[]>();
    for (const e of ordered)
      for (const id of referencedIds(e, entries)) map.set(id, [...(map.get(id) ?? []), e]);
    return map;
  }, [ordered, entries]);

  // ---------- Jumping to a section ----------
  const jumpTo = useCallback((id: string) => {
    document.getElementById(`section-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    setFlash(id);
    setTimeout(() => setFlash((f) => (f === id ? null : f)), 1600);
  }, []);

  // ---------- Saving a section ----------
  async function saveSection(draft: Entry) {
    const before = entries.find((e) => e.id === draft.id)!;
    const { title, body, url, saved_copy } = draft;
    const { error } = await db.from("entries").update({ title, body, url, saved_copy }).eq("id", draft.id);
    if (error) return setError(error.message);

    let updated = entries.map((e) => (e.id === draft.id ? { ...e, ...draft } : e));
    // Renamed? Point every [[Old Title]] at the new title
    if (before.title !== draft.title) {
      try {
        const changed = await renameReferences(db, updated.filter((e) => e.id !== draft.id), before.title, draft.title);
        updated = updated.map((e) => changed.find((c) => c.id === e.id) ?? e);
      } catch (err) {
        setError((err as Error).message);
      }
    }
    setEntries(updated);
    setEditing(null);
  }

  // ---------- Reordering ----------
  // Moves a section up or down, then renumbers the report 0, 1, 2...
  async function move(id: string, by: -1 | 1) {
    const list = [...ordered];
    const from = list.findIndex((e) => e.id === id);
    const to = from + by;
    if (to < 0 || to >= list.length) return;
    [list[from], list[to]] = [list[to], list[from]];

    const renumbered = list.map((e, i) => ({ ...e, notebook_order: i }));
    const changed = renumbered.filter((e) => entries.find((o) => o.id === e.id)!.notebook_order !== e.notebook_order);
    setEntries(renumbered);
    const results = await Promise.all(
      changed.map((e) => db.from("entries").update({ notebook_order: e.notebook_order }).eq("id", e.id))
    );
    const failed = results.find((r) => r.error);
    if (failed?.error) setError(failed.error.message);
  }

  // ---------- New note ----------
  // Added to the end of the report, and pinned below everything on the corkboard
  async function addNote() {
    const lowest = entries.reduce((max, e) => Math.max(max, e.board_y), 0);
    const { data, error } = await db
      .from("entries")
      .insert({
        case_file_id: caseId,
        type: "note",
        title: "New lead",
        board_x: 80,
        board_y: entries.length ? lowest + 320 : 80,
        notebook_order: entries.reduce((max, e) => Math.max(max, e.notebook_order), -1) + 1,
      })
      .select()
      .single();
    if (error) return setError(error.message);
    setEntries((es) => [...es, data as Entry]);
    setEditing((data as Entry).id);
    setTimeout(() => jumpTo((data as Entry).id), 50);
  }

  async function renameCase(newTitle: string) {
    const old = title;
    setRenaming(false);
    setTitle(newTitle);
    const { error } = await db.from("case_files").update({ title: newTitle }).eq("id", caseId);
    if (error) {
      setError(error.message);
      setTitle(old);
    }
  }

  // Note text with [[references]] turned into links
  function noteText(body: string) {
    return (
      <p className="section-text">
        {pieces(body).map((p, i) => {
          if ("text" in p) return <span key={i}>{p.text}</span>;
          const target = resolve(p.ref, entries);
          return target ? (
            <button key={i} className="ref" onClick={() => jumpTo(target.id)} title={`Go to ${number(target.id)}. ${target.title}`}>
              {p.ref}
            </button>
          ) : (
            <span key={i} className="ref missing" title="No section has this title">
              {p.ref}
            </span>
          );
        })}
      </p>
    );
  }

  const stringsFor = (id: string) =>
    strings
      .filter((s) => s.from_entry === id || s.to_entry === id)
      .map((s) => ({ ...s, other: entries.find((e) => e.id === (s.from_entry === id ? s.to_entry : s.from_entry)) }))
      .filter((s) => s.other);

  const today = new Date().toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });

  return (
    <div className="report-page">
      <div className="board-toolbar">
        <Link href="/">&larr; Desk</Link>
        {renaming ? (
          <RenameField initial={title} className="toolbar-rename" onSave={renameCase} onCancel={() => setRenaming(false)} />
        ) : (
          <h2 className={title ? "renameable" : undefined} title={title ? "Click to rename" : undefined} onClick={() => title && setRenaming(true)}>
            {title || "Loading case..."}
          </h2>
        )}
        <CaseTabs caseId={caseId} active="report" />
        <div className="toolbar-actions">
          <button onClick={() => window.print()}>Print</button>
          <button onClick={addNote}>+ New Note</button>
        </div>
      </div>
      {error && <p className="error">{error}</p>}

      <div className="report-scroll">
        <article className="report-paper">
          <header className="report-header">
            <span className="report-stamp">Case Report</span>
            <h1>{title}</h1>
            <p className="report-meta">
              Prepared {today} &middot; {ordered.length} {ordered.length === 1 ? "section" : "sections"} &middot;{" "}
              {strings.length} {strings.length === 1 ? "string" : "strings"} of theory
            </p>
          </header>

          {loaded && ordered.length === 0 && (
            <p className="report-empty">
              Nothing filed yet. Pin leads and evidence on the <Link href={`/case/${caseId}`}>corkboard</Link>, or start
              with a new note here.
            </p>
          )}

          {ordered.length > 0 && (
            <nav className="report-contents">
              <h2>Contents</h2>
              <ol>
                {ordered.map((e) => (
                  <li key={e.id}>
                    <button className="ref" onClick={() => jumpTo(e.id)}>{e.title}</button>
                    <span className="contents-kind">{KIND_LABEL[e.type]}</span>
                  </li>
                ))}
              </ol>
            </nav>
          )}

          {ordered.map((e, i) => (
            <section key={e.id} id={`section-${e.id}`} className={`report-section ${flash === e.id ? "flash" : ""}`}>
              {editing === e.id ? (
                <SectionEditor
                  entry={e}
                  entries={entries}
                  onSave={saveSection}
                  onCancel={() => setEditing(null)}
                />
              ) : (
                <>
                  <div className="section-head">
                    <h2>
                      <span className="section-number">{i + 1}.</span> {e.title}
                    </h2>
                    <span className="section-kind">{KIND_LABEL[e.type]}</span>
                  </div>

                  {e.type === "source" && e.url && (
                    <p className="section-url">
                      <a href={e.url} target="_blank" rel="noreferrer">{e.url}</a>
                    </p>
                  )}

                  {e.type === "image" && e.file_path && (
                    <figure className="section-photo">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={fileUrl(e.file_path)} alt={e.title} onClick={() => setViewing(e)} />
                    </figure>
                  )}

                  {e.type === "pdf" && e.file_path && (
                    <p className="section-doc">
                      Attached document.{" "}
                      <button className="ref" onClick={() => setViewing(e)}>Read document</button>
                    </p>
                  )}

                  {e.body ? noteText(e.body) : <p className="section-text empty">No notes yet.</p>}

                  {e.type === "source" && e.saved_copy && (
                    <details className="saved-copy">
                      <summary>Saved copy of the page</summary>
                      <p>{e.saved_copy}</p>
                    </details>
                  )}

                  {stringsFor(e.id).length > 0 && (
                    <div className="section-strings">
                      <h3>Red string</h3>
                      <ul>
                        {stringsFor(e.id).map((s) => (
                          <li key={s.id}>
                            Tied to{" "}
                            <button className="ref" onClick={() => jumpTo(s.other!.id)}>
                              {number(s.other!.id)}. {s.other!.title}
                            </button>
                            {s.theory_note.trim() ? <>: <em>{s.theory_note}</em></> : null}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {(mentionedIn.get(e.id) ?? []).length > 0 && (
                    <p className="section-mentions">
                      Mentioned in{" "}
                      {mentionedIn.get(e.id)!.map((m, k) => (
                        <span key={m.id}>
                          {k > 0 && ", "}
                          <button className="ref" onClick={() => jumpTo(m.id)}>
                            {number(m.id)}. {m.title}
                          </button>
                        </span>
                      ))}
                    </p>
                  )}

                  <div className="section-tools">
                    <button onClick={() => setEditing(e.id)}>Edit</button>
                    <button onClick={() => move(e.id, -1)} disabled={i === 0} title="Move up">&uarr;</button>
                    <button onClick={() => move(e.id, 1)} disabled={i === ordered.length - 1} title="Move down">&darr;</button>
                  </div>
                </>
              )}
            </section>
          ))}
        </article>
      </div>

      {viewing && <EvidenceViewer entry={viewing} onClose={() => setViewing(null)} />}
    </div>
  );
}

// ---------- Editing a section in place ----------
function SectionEditor({
  entry, entries, onSave, onCancel,
}: {
  entry: Entry;
  entries: Entry[];
  onSave: (e: Entry) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState(entry);
  const body = useRef<HTMLTextAreaElement>(null);
  const set = <K extends keyof Entry>(k: K, v: Entry[K]) => setDraft((d) => ({ ...d, [k]: v }));

  return (
    <div className="section-editor">
      <label>Title</label>
      <input value={draft.title} onChange={(e) => set("title", e.target.value)} autoFocus />

      {draft.type === "source" && (
        <>
          <label>Link</label>
          <input value={draft.url ?? ""} onChange={(e) => set("url", e.target.value)} placeholder="https://..." />
        </>
      )}

      <div className="editor-label-row">
        <label>Notes</label>
        <ReferencePicker
          entries={entries}
          exclude={entry.id}
          onPick={(ref) => body.current && set("body", insertAtCursor(body.current, ref))}
        />
      </div>
      <textarea ref={body} rows={8} value={draft.body} onChange={(e) => set("body", e.target.value)} />
      <p className="editor-hint">Link another section by writing its title in double brackets, like [[The Hunter]].</p>

      {draft.type === "source" && (
        <>
          <label>Saved copy (optional, paste the page contents)</label>
          <textarea rows={4} value={draft.saved_copy ?? ""} onChange={(e) => set("saved_copy", e.target.value)} />
        </>
      )}

      <div className="actions">
        <button onClick={() => draft.title.trim() && onSave({ ...draft, title: draft.title.trim() })}>File It</button>
        <button onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}

export default function Report({ caseId }: { caseId: string }) {
  if (!supabaseConfigured()) {
    return (
      <main className="desk-page">
        <p className="error">
          Missing Supabase keys. Copy .env.local.example to .env.local, fill it in, then restart npm run dev.
        </p>
      </main>
    );
  }
  return <ReportInner caseId={caseId} />;
}
