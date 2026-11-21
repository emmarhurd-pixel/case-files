"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ReactFlow,
  ReactFlowProvider,
  Controls,
  ConnectionMode,
  useNodesState,
  useEdgesState,
  useReactFlow,
  type Connection as FlowConnection,
  type NodeMouseHandler,
  type OnNodeDrag,
  type EdgeMouseHandler,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";

import { supabase, supabaseConfigured } from "@/lib/supabase";
import type { Entry, Connection, EntryType } from "@/lib/types";
import EntryCard, { type EntryNode } from "./EntryCard";
import RenameField from "./RenameField";
import RedStringEdge, { DraggingString, ReferenceThread, type StringEdge, STRING_Z } from "./RedStringEdge";
import CaseTabs from "./CaseTabs";
import EvidenceViewer from "./EvidenceViewer";
import ReferencePicker from "./ReferencePicker";
import { insertAtCursor, referencedIds, renameReferences } from "@/lib/references";
import { BoardContext } from "./boardContext";
import { ACCEPT, kindOf, problemWith, removeFiles, titleFromName, uploadEvidence } from "@/lib/storage";

const nodeTypes = { entry: EntryCard };
const edgeTypes = { string: RedStringEdge, reference: ReferenceThread };

const toNode = (e: Entry): EntryNode => ({
  id: e.id,
  type: "entry",
  position: { x: e.board_x, y: e.board_y },
  data: { entry: e },
});

const toEdge = (c: Connection): StringEdge => ({
  id: c.id,
  type: "string",
  source: c.from_entry,
  target: c.to_entry,
  zIndex: STRING_Z, // strings drape over the cards, like on a real board
  data: { theory: c.theory_note },
});

function BoardInner({ caseId }: { caseId: string }) {
  const db = supabase();
  const { screenToFlowPosition } = useReactFlow();

  const [title, setTitle] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [nodes, setNodes, onNodesChange] = useNodesState<EntryNode>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<StringEdge>([]);
  const [selectedEntry, setSelectedEntry] = useState<Entry | null>(null);
  const [selectedString, setSelectedString] = useState<Connection | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [viewing, setViewing] = useState<Entry | null>(null); // evidence viewer
  const [uploading, setUploading] = useState(0);
  const [dropping, setDropping] = useState(false); // files dragged over the board
  const fileInput = useRef<HTMLInputElement>(null);
  const [loaded, setLoaded] = useState(false);

  // ---------- Load the case ----------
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
      setNodes((entriesRes.data as Entry[]).map(toNode));
      setEdges((connRes.data as Connection[]).map(toEdge));
      setLoaded(true);
      // Saved now so a "recently opened" shelf or auto-filing is easy later
      db.from("case_files").update({ last_opened_at: new Date().toISOString() }).eq("id", caseId).then();
    })();
  }, [caseId, db, setNodes, setEdges]);

  // The browser tab shows which case this is
  useEffect(() => {
    if (title) document.title = `${title} · Corkboard · Case Files`;
  }, [title]);

  // ---------- Cards ----------
  // Where a new card goes in the case report: after everything else.
  // (A small whole number: the database column holds up to about 2 billion.)
  const nextOrder = useCallback(
    () => nodes.reduce((max, n) => Math.max(max, n.data.entry.notebook_order), -1) + 1,
    [nodes]
  );

  const addEntry = useCallback(async () => {
    const center = screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 });
    const { data, error } = await db
      .from("entries")
      .insert({
        case_file_id: caseId,
        type: "note",
        title: "New lead",
        board_x: center.x - 100 + Math.random() * 60,
        board_y: center.y - 60 + Math.random() * 60,
        notebook_order: nextOrder(),
      })
      .select()
      .single();
    if (error) return setError(error.message);
    setNodes((ns) => [...ns, toNode(data as Entry)]);
    setSelectedString(null);
    setSelectedEntry(data as Entry);
  }, [db, caseId, nextOrder, screenToFlowPosition, setNodes]);

  // ---------- Uploads (images + PDFs) ----------
  // Each file is uploaded to Storage, then becomes a card. Cards land where
  // the files were dropped, or in the middle of the screen from the button.
  const addFiles = useCallback(
    async (files: File[], screenPoint?: { x: number; y: number }) => {
      if (files.length === 0) return;
      const problems = files.map(problemWith).filter(Boolean);
      const usable = files.filter((f) => !problemWith(f));
      setError(problems.length ? problems.join(" ") : null);

      const origin = screenToFlowPosition(
        screenPoint ?? { x: window.innerWidth / 2, y: window.innerHeight / 2 }
      );
      setUploading((n) => n + usable.length);
      const firstOrder = nextOrder();

      await Promise.all(
        usable.map(async (file, i) => {
          try {
            const path = await uploadEvidence(caseId, file);
            const { data, error } = await db
              .from("entries")
              .insert({
                case_file_id: caseId,
                type: kindOf(file),
                title: titleFromName(file.name),
                file_path: path,
                // several files at once are laid out in rows of 4, side by side
                board_x: origin.x - 105 + (i % 4) * 250,
                board_y: origin.y - 40 + Math.floor(i / 4) * 320,
                notebook_order: firstOrder + i,
              })
              .select()
              .single();
            if (error) {
              await removeFiles([path]); // don't leave an orphaned file behind
              throw new Error(error.message);
            }
            setNodes((ns) => [...ns, toNode(data as Entry)]);
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setUploading((n) => n - 1);
          }
        })
      );
    },
    [db, caseId, screenToFlowPosition, setNodes, nextOrder]
  );

  function onDragOver(e: React.DragEvent) {
    if (!e.dataTransfer.types.includes("Files")) return;
    e.preventDefault(); // allows dropping
    e.dataTransfer.dropEffect = "copy";
    setDropping(true);
  }

  function onDrop(e: React.DragEvent) {
    if (!e.dataTransfer.types.includes("Files")) return;
    e.preventDefault(); // stop the browser from opening the file
    setDropping(false);
    addFiles(Array.from(e.dataTransfer.files), { x: e.clientX, y: e.clientY });
  }


  const onNodeDragStop: OnNodeDrag<EntryNode> = useCallback(
    (_, node) => {
      db.from("entries")
        .update({ board_x: node.position.x, board_y: node.position.y })
        .eq("id", node.id)
        .then(({ error }) => error && setError(error.message));
    },
    [db]
  );

  const onNodeClick: NodeMouseHandler<EntryNode> = useCallback((_, node) => {
    setSelectedString(null);
    setSelectedEntry({ ...node.data.entry });
  }, []);

  async function saveEntry(entry: Entry) {
    const { id, title, body, type, url, saved_copy } = entry;
    const before = nodes.find((n) => n.id === id)?.data.entry;
    const { error } = await db.from("entries").update({ title, body, type, url, saved_copy }).eq("id", id);
    if (error) return setError(error.message);
    setNodes((ns) => ns.map((n) => (n.id === id ? { ...n, data: { entry: { ...n.data.entry, ...entry } } } : n)));
    setSelectedEntry(null);

    // Renamed? Point every [[Old Title]] in the other notes at the new title
    if (before && before.title !== title) {
      try {
        const others = nodes.filter((n) => n.id !== id).map((n) => n.data.entry);
        const changed = await renameReferences(db, others, before.title, title);
        setNodes((ns) =>
          ns.map((n) => {
            const c = changed.find((e) => e.id === n.id);
            return c ? { ...n, data: { entry: c } } : n;
          })
        );
      } catch (err) {
        setError((err as Error).message);
      }
    }
  }

  // Dotted threads: drawn automatically wherever a note links to another
  // card with [[Title]]. They aren't saved; they follow the notes.
  const allEdges = useMemo(() => {
    const entries = nodes.map((n) => n.data.entry);
    const seen = new Set<string>();
    const threads: StringEdge[] = [];
    for (const e of entries) {
      for (const target of referencedIds(e, entries)) {
        const key = [e.id, target].sort().join("|");
        if (seen.has(key)) continue;
        seen.add(key);
        threads.push({
          id: `ref-${key}`,
          type: "reference",
          source: e.id,
          target,
          zIndex: STRING_Z - 1, // just under the red strings
          selectable: false,
          deletable: false,
          focusable: false,
          data: { theory: "" },
        });
      }
    }
    return [...edges, ...threads];
  }, [nodes, edges]);

  async function deleteEntry(id: string) {
    const filePath = nodes.find((n) => n.id === id)?.data.entry.file_path;
    const { error } = await db.from("entries").delete().eq("id", id);
    if (error) return setError(error.message);
    // Burn the stored photo / PDF too, so it doesn't sit in Storage forever
    removeFiles([filePath]).catch((err) => setError(err.message));
    // Strings attached to it are removed by the database cascade too
    setNodes((ns) => ns.filter((n) => n.id !== id));
    setEdges((es) => es.filter((e) => e.source !== id && e.target !== id));
    setSelectedEntry(null);
  }

  // ---------- Red string ----------
  const onConnect = useCallback(
    async (c: FlowConnection) => {
      if (!c.source || !c.target || c.source === c.target) return;
      const exists = edges.some(
        (e) => (e.source === c.source && e.target === c.target) || (e.source === c.target && e.target === c.source)
      );
      if (exists) return;
      const { data, error } = await db
        .from("connections")
        .insert({ case_file_id: caseId, from_entry: c.source, to_entry: c.target })
        .select()
        .single();
      if (error) return setError(error.message);
      setEdges((es) => [...es, toEdge(data as Connection)]);
    },
    [db, caseId, edges, setEdges]
  );

  const onEdgeClick: EdgeMouseHandler<StringEdge> = useCallback((_, edge) => {
    if (edge.type !== "string") return; // dotted reference threads have no theory
    setSelectedEntry(null);
    setSelectedString({
      id: edge.id,
      case_file_id: caseId,
      from_entry: edge.source,
      to_entry: edge.target,
      theory_note: edge.data?.theory ?? "",
    });
  }, [caseId]);

  async function saveTheory(conn: Connection) {
    const { error } = await db.from("connections").update({ theory_note: conn.theory_note }).eq("id", conn.id);
    if (error) return setError(error.message);
    setEdges((es) => es.map((e) => (e.id === conn.id ? { ...e, data: { theory: conn.theory_note } } : e)));
    setSelectedString(null);
  }

  async function cutString(id: string) {
    const { error } = await db.from("connections").delete().eq("id", id);
    if (error) return setError(error.message);
    setEdges((es) => es.filter((e) => e.id !== id));
    setSelectedString(null);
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

  const titleOf = (id: string) => nodes.find((n) => n.id === id)?.data.entry.title ?? "?";

  return (
    <div className="board-page">
      <div className="board-toolbar">
        <Link href="/">&larr; Desk</Link>
        {renaming ? (
          <RenameField
            initial={title}
            className="toolbar-rename"
            onSave={renameCase}
            onCancel={() => setRenaming(false)}
          />
        ) : (
          <h2
            className={title ? "renameable" : undefined}
            title={title ? "Click to rename" : undefined}
            onClick={() => title && setRenaming(true)}
          >
            {title || "Loading case..."}
          </h2>
        )}
        <CaseTabs caseId={caseId} active="board" />
        <div className="toolbar-actions">
          {uploading > 0 && <span className="uploading">Filing {uploading} item{uploading > 1 ? "s" : ""}…</span>}
          <button onClick={() => fileInput.current?.click()}>+ Add Evidence</button>
          <button onClick={addEntry}>+ Pin a Lead</button>
        </div>
        <input
          ref={fileInput}
          type="file"
          accept={ACCEPT}
          multiple
          hidden
          onChange={(e) => {
            addFiles(Array.from(e.target.files ?? []));
            e.target.value = ""; // so the same file can be picked again
          }}
        />
      </div>
      {error && <p className="error">{error}</p>}

      <BoardContext.Provider value={{ view: setViewing }}>
      <div
        className={`cork ${dropping ? "dropping" : ""}`}
        style={{ position: "relative" }}
        onDragOver={onDragOver}
        onDragLeave={(e) => {
          // only when leaving the board itself, not moving between cards
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropping(false);
        }}
        onDrop={onDrop}
      >
        {dropping && <div className="drop-hint">Drop photos or PDFs to pin them here</div>}
        {loaded && nodes.length === 0 && !dropping && (
          <div className="board-empty">
            <p>An empty board.</p>
            <p>
              Pin a lead to start a note, or drag photos and PDFs straight onto the cork. Then tie cards together by
              dragging from one push pin to another.
            </p>
          </div>
        )}
        <ReactFlow
          nodes={nodes}
          edges={allEdges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeDragStop={onNodeDragStop}
          onNodeClick={onNodeClick}
          onEdgeClick={onEdgeClick}
          onConnect={onConnect}
          onPaneClick={() => { setSelectedEntry(null); setSelectedString(null); }}
          connectionMode={ConnectionMode.Loose}
          connectionLineComponent={DraggingString}
          elevateNodesOnSelect={false}
          deleteKeyCode={null}
          fitView
          minZoom={0.2}
        >
          <Controls showInteractive={false} />
        </ReactFlow>

        {selectedEntry && (
          <EntryPanel
            key={selectedEntry.id}
            entry={selectedEntry}
            onSave={saveEntry}
            onDelete={deleteEntry}
            onView={setViewing}
            entries={nodes.map((n) => n.data.entry)}
            onClose={() => setSelectedEntry(null)}
          />
        )}

        {selectedString && (
          <TheoryPanel
            key={selectedString.id}
            conn={selectedString}
            fromTitle={titleOf(selectedString.from_entry)}
            toTitle={titleOf(selectedString.to_entry)}
            onSave={saveTheory}
            onCut={cutString}
            onClose={() => setSelectedString(null)}
          />
        )}
      </div>
      </BoardContext.Provider>

      {viewing && <EvidenceViewer entry={viewing} onClose={() => setViewing(null)} />}
    </div>
  );
}

// ---------- Panels ----------

function EntryPanel({
  entry, entries, onSave, onDelete, onView, onClose,
}: {
  entry: Entry;
  entries: Entry[];
  onSave: (e: Entry) => void;
  onDelete: (id: string) => void;
  onView: (e: Entry) => void;
  onClose: () => void;
}) {
  const notes = useRef<HTMLTextAreaElement>(null);
  const isFile = entry.type === "image" || entry.type === "pdf";
  const [draft, setDraft] = useState(entry);
  const set = <K extends keyof Entry>(k: K, v: Entry[K]) => setDraft((d) => ({ ...d, [k]: v }));

  return (
    <div className="slip">
      <h3>Evidence</h3>
      <label>Title</label>
      <input value={draft.title} onChange={(e) => set("title", e.target.value)} />

      {isFile ? (
        // Photos and documents stay what they are; only their title + notes change
        <>
          <label>{entry.type === "image" ? "Photo" : "Document"}</label>
          <button type="button" onClick={() => onView(entry)}>
            {entry.type === "image" ? "Enlarge photo" : "Read document"}
          </button>
        </>
      ) : (
        <>
          <label>Type</label>
          <select value={draft.type} onChange={(e) => set("type", e.target.value as EntryType)}>
            <option value="note">Note</option>
            <option value="source">Source</option>
          </select>
        </>
      )}

      {draft.type === "source" && (
        <>
          <label>Link</label>
          <input value={draft.url ?? ""} onChange={(e) => set("url", e.target.value)} placeholder="https://..." />
          <label>Saved copy (optional, paste the page contents)</label>
          <textarea rows={4} value={draft.saved_copy ?? ""} onChange={(e) => set("saved_copy", e.target.value)} />
        </>
      )}

      <div className="editor-label-row">
        <label>Notes</label>
        <ReferencePicker
          entries={entries}
          exclude={entry.id}
          onPick={(ref) => notes.current && set("body", insertAtCursor(notes.current, ref))}
        />
      </div>
      <textarea ref={notes} rows={6} value={draft.body} onChange={(e) => set("body", e.target.value)} />

      <div className="actions">
        <button onClick={() => onSave(draft)}>File It</button>
        <button onClick={onClose}>Cancel</button>
        <span className="spacer" />
        <button className="danger" onClick={() => onDelete(entry.id)}>Burn</button>
      </div>
    </div>
  );
}

function TheoryPanel({
  conn, fromTitle, toTitle, onSave, onCut, onClose,
}: {
  conn: Connection;
  fromTitle: string;
  toTitle: string;
  onSave: (c: Connection) => void;
  onCut: (id: string) => void;
  onClose: () => void;
}) {
  const [note, setNote] = useState(conn.theory_note);
  return (
    <div className="slip">
      <h3>Theory</h3>
      <p className="typed" style={{ margin: "0 0 0.5rem", fontSize: "0.9rem" }}>
        {fromTitle} &harr; {toTitle}
      </p>
      <textarea
        rows={7}
        autoFocus
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="How are these connected?"
      />
      <div className="actions">
        <button onClick={() => onSave({ ...conn, theory_note: note })}>Save Theory</button>
        <button onClick={onClose}>Cancel</button>
        <span className="spacer" />
        <button className="danger" onClick={() => onCut(conn.id)}>Cut String</button>
      </div>
    </div>
  );
}

export default function Board({ caseId }: { caseId: string }) {
  if (!supabaseConfigured()) {
    return (
      <main className="desk-page">
        <p className="error">
          Missing Supabase keys. Copy .env.local.example to .env.local, fill it in, then restart npm run dev.
        </p>
      </main>
    );
  }
  return (
    <ReactFlowProvider>
      <BoardInner caseId={caseId} />
    </ReactFlowProvider>
  );
}
