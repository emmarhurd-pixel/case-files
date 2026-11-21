"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  KeyboardSensor,
  closestCenter,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  horizontalListSortingStrategy,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { supabase, supabaseConfigured, DEMO_OWNER_ID } from "@/lib/supabase";
import { removeFiles } from "@/lib/storage";
import { DEMO_CRATE_LABEL, loadDemo } from "@/lib/demo";
import type { CaseFile, Crate } from "@/lib/types";
import Folder, { FolderFace } from "./Folder";
import CrateBox, { CrateFace } from "./CrateBox";

// Drag ids look like "file:<id>" or "crate:<id>"; the two areas a folder
// can be dropped into are "desk" and "drawer" (the open crate).
type Where = { kind: "desk" } | { kind: "crate"; id: string };
const split = (dragId: string) => {
  const [type, id] = String(dragId).split(":");
  return { type, id };
};

// A drop zone wrapped around a row of folders
function DropArea({ id, className, children }: { id: string; className: string; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div ref={setNodeRef} className={`${className} ${isOver ? "over" : ""}`}>
      {children}
    </div>
  );
}

function DashboardInner() {
  const db = supabase();
  const [files, setFiles] = useState<CaseFile[]>([]);
  const [crates, setCrates] = useState<Crate[]>([]);
  const [openCrate, setOpenCrate] = useState<string | null>(null);
  const [pickingFor, setPickingFor] = useState<string | null>(null); // file needing a crate
  const [newTitle, setNewTitle] = useState("");
  const [dragging, setDragging] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [loadingDemo, setLoadingDemo] = useState(false);
  // Stops the click at the end of a drag from also opening a case or crate
  const justDragged = useRef(false);

  // ---------- Loading ----------
  const load = useCallback(async () => {
    const [filesRes, cratesRes] = await Promise.all([
      db.from("case_files").select("*").eq("owner_id", DEMO_OWNER_ID),
      db.from("crates").select("*").eq("owner_id", DEMO_OWNER_ID).order("position"),
    ]);
    const err = filesRes.error || cratesRes.error;
    if (err) return setError(err.message);
    setFiles(filesRes.data as CaseFile[]);
    setCrates(cratesRes.data as Crate[]);
    setLoaded(true);
  }, [db]);

  useEffect(() => {
    load();
  }, [load]);

  // ---------- What goes where ----------
  const crateIds = useMemo(() => new Set(crates.map((c) => c.id)), [crates]);
  // A file whose crate no longer exists is treated as being on the desk
  const isOnDesk = useCallback((f: CaseFile) => f.on_desk || !f.crate_id || !crateIds.has(f.crate_id), [crateIds]);

  const deskFiles = useMemo(
    () =>
      files
        .filter(isOnDesk)
        .sort((a, b) => a.desk_position - b.desk_position || b.created_at.localeCompare(a.created_at)),
    [files, isOnDesk]
  );
  const filesIn = useCallback(
    (crateId: string) =>
      files.filter((f) => !isOnDesk(f) && f.crate_id === crateId).sort((a, b) => a.crate_order - b.crate_order),
    [files, isOnDesk]
  );

  // Saves only the fields that changed, for every file that changed
  async function saveFiles(next: CaseFile[]) {
    const before = new Map(files.map((f) => [f.id, f]));
    const changed = next.filter((f) => {
      const b = before.get(f.id);
      return (
        !b ||
        b.on_desk !== f.on_desk ||
        b.crate_id !== f.crate_id ||
        b.desk_position !== f.desk_position ||
        b.crate_order !== f.crate_order
      );
    });
    setFiles(next);
    const results = await Promise.all(
      changed.map(({ id, on_desk, crate_id, desk_position, crate_order }) =>
        db.from("case_files").update({ on_desk, crate_id, desk_position, crate_order }).eq("id", id)
      )
    );
    const failed = results.find((r) => r.error);
    if (failed?.error) {
      setError(failed.error.message);
      load(); // put things back the way the database has them
    }
  }

  // Moves a file onto the desk or into a crate, at a spot in that row
  // (the end if no spot is given), and renumbers the rows it left and joined.
  function place(fileId: string, where: Where, index?: number) {
    const file = files.find((f) => f.id === fileId);
    if (!file) return;

    const target = where.kind === "desk" ? deskFiles : filesIn(where.id);
    const row = target.filter((f) => f.id !== fileId);
    const moved: CaseFile =
      where.kind === "desk"
        ? { ...file, on_desk: true } // keeps crate_id, so "File away" knows where it came from
        : { ...file, on_desk: false, crate_id: where.id };
    row.splice(index ?? row.length, 0, moved);

    const renumbered = new Map<string, CaseFile>();
    row.forEach((f, i) =>
      renumbered.set(f.id, where.kind === "desk" ? { ...f, desk_position: i } : { ...f, crate_order: i })
    );
    saveFiles(files.map((f) => renumbered.get(f.id) ?? f));
  }

  // ---------- Desk actions ----------
  async function openCase(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim()) return;
    // New cases go to the front of the desk
    const front = deskFiles.reduce((min, f) => Math.min(min, f.desk_position), 0) - 1;
    const { data, error } = await db
      .from("case_files")
      .insert({ owner_id: DEMO_OWNER_ID, title: newTitle.trim(), on_desk: true, desk_position: front })
      .select()
      .single();
    if (error) return setError(error.message);
    setNewTitle("");
    setFiles((fs) => [...fs, data as CaseFile]);
  }

  async function renameCase(id: string, title: string) {
    setFiles((fs) => fs.map((f) => (f.id === id ? { ...f, title } : f)));
    const { error } = await db.from("case_files").update({ title }).eq("id", id);
    if (error) {
      setError(error.message);
      load();
    }
  }

  async function shredCase(id: string) {
    // Find the case's photos and PDFs first: once the case is deleted,
    // the database cascade removes its cards (and the record of those files).
    const { data: withFiles, error: findError } = await db
      .from("entries")
      .select("file_path")
      .eq("case_file_id", id)
      .not("file_path", "is", null);
    if (findError) return setError(findError.message);

    const { error } = await db.from("case_files").delete().eq("id", id);
    if (error) return setError(error.message);
    setFiles((fs) => fs.filter((f) => f.id !== id));

    try {
      await removeFiles((withFiles ?? []).map((e) => e.file_path));
    } catch (err) {
      setError((err as Error).message);
    }
  }

  // "File away": back into the crate it came from, or ask which crate
  function fileAway(file: CaseFile) {
    if (file.crate_id && crateIds.has(file.crate_id)) place(file.id, { kind: "crate", id: file.crate_id });
    else setPickingFor(file.id);
  }

  // ---------- Crate actions ----------
  async function newCrate(label = "Unlabeled Crate"): Promise<Crate | null> {
    const position = crates.reduce((max, c) => Math.max(max, c.position), -1) + 1;
    const { data, error } = await db
      .from("crates")
      .insert({ owner_id: DEMO_OWNER_ID, label, position })
      .select()
      .single();
    if (error) {
      setError(error.message);
      return null;
    }
    setCrates((cs) => [...cs, data as Crate]);
    return data as Crate;
  }

  async function relabelCrate(id: string, label: string) {
    setCrates((cs) => cs.map((c) => (c.id === id ? { ...c, label } : c)));
    const { error } = await db.from("crates").update({ label }).eq("id", id);
    if (error) {
      setError(error.message);
      load();
    }
  }

  // Throwing out a crate puts its files back on the desk first
  async function removeCrate(id: string) {
    const inside = filesIn(id);
    const deskEnd = deskFiles.length;
    const next = files.map((f) => {
      const i = inside.findIndex((x) => x.id === f.id);
      return i === -1 ? f : { ...f, on_desk: true, crate_id: null, desk_position: deskEnd + i };
    });
    await saveFiles(next);
    const { error } = await db.from("crates").delete().eq("id", id);
    if (error) return setError(error.message);
    setCrates((cs) => cs.filter((c) => c.id !== id));
    if (openCrate === id) setOpenCrate(null);
  }

  async function reorderCrates(fromId: string, toId: string) {
    const from = crates.findIndex((c) => c.id === fromId);
    const to = crates.findIndex((c) => c.id === toId);
    const next = arrayMove(crates, from, to).map((c, i) => ({ ...c, position: i }));
    const changed = next.filter((c) => crates.find((o) => o.id === c.id)!.position !== c.position);
    setCrates(next);
    const results = await Promise.all(
      changed.map((c) => db.from("crates").update({ position: c.position }).eq("id", c.id))
    );
    const failed = results.find((r) => r.error);
    if (failed?.error) setError(failed.error.message);
  }

  // ---------- Demo cases (for trying the app / the portfolio) ----------
  async function addDemo() {
    setLoadingDemo(true);
    try {
      const position = crates.reduce((max, c) => Math.max(max, c.position), -1) + 1;
      await loadDemo(db, DEMO_OWNER_ID, position);
    } catch (err) {
      setError((err as Error).message);
    }
    await load(); // whatever got created shows up, even if something failed partway
    setLoadingDemo(false);
  }
  const hasDemo = crates.some((c) => c.label === DEMO_CRATE_LABEL);

  // ---------- Dragging ----------
  const sensors = useSensors(
    // A small move is needed before a drag starts, so plain clicks still work
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  // Folders can land on folders, crates, the desk or the open crate;
  // crates only rearrange among crates. When the pointer is in a gap
  // between folders, use the nearest folder in that row instead.
  const collisions: CollisionDetection = useCallback((args) => {
    const activeType = split(String(args.active.id)).type;
    const containers = args.droppableContainers.filter((c) =>
      activeType === "crate" ? String(c.id).startsWith("crate:") : true
    );
    const hits = pointerWithin({ ...args, droppableContainers: containers });
    const items = hits.filter((h) => String(h.id).includes(":"));
    if (items.length) return items;
    if (hits.length) {
      const area = String(hits[0].id); // "desk" or "drawer"
      const inArea = containers.filter((c) => c.data.current?.sortable?.containerId === area);
      const nearest = closestCenter({ ...args, droppableContainers: inArea });
      return nearest.length ? nearest : hits;
    }
    return activeType === "crate" ? closestCenter({ ...args, droppableContainers: containers }) : [];
  }, []);

  function onDragStart(e: DragStartEvent) {
    setDragging(String(e.active.id));
    setPickingFor(null);
  }

  function onDragEnd(e: DragEndEvent) {
    setDragging(null);
    justDragged.current = true;
    setTimeout(() => (justDragged.current = false), 0);
    if (!e.over) return;

    const a = split(String(e.active.id));
    const overId = String(e.over.id);
    const o = split(overId);

    if (a.type === "crate") {
      if (o.type === "crate" && o.id !== a.id) reorderCrates(a.id, o.id);
      return;
    }

    // A folder was dropped...
    if (o.type === "crate") return place(a.id, { kind: "crate", id: o.id }); // ...on a crate
    if (overId === "desk") return place(a.id, { kind: "desk" }); // ...on the desk
    if (overId === "drawer" && openCrate) return place(a.id, { kind: "crate", id: openCrate }); // ...in the open crate
    if (o.type === "file" && o.id !== a.id) {
      // ...on another folder: take that folder's spot in its row
      const target = files.find((f) => f.id === o.id);
      if (!target) return;
      if (isOnDesk(target)) place(a.id, { kind: "desk" }, deskFiles.findIndex((f) => f.id === o.id));
      else place(a.id, { kind: "crate", id: target.crate_id! }, filesIn(target.crate_id!).findIndex((f) => f.id === o.id));
    }
  }

  const draggingFile = dragging ? files.find((f) => `file:${f.id}` === dragging) : undefined;
  const draggingCrate = dragging ? crates.find((c) => `crate:${c.id}` === dragging) : undefined;
  const crateById = (id: string | null) => crates.find((c) => c.id === id);
  const opened = crateById(openCrate);

  return (
    <main className="desk-page">
      {error && <p className="error">{error}</p>}
      <h1>The Desk</h1>

      <form className="new-case" onSubmit={openCase}>
        <input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="Name a new case..." />
        <button type="submit">Open Case</button>
      </form>

      <DndContext
        sensors={sensors}
        collisionDetection={collisions}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragCancel={() => setDragging(null)}
      >
        {/* ---------- The desk: cases in use ---------- */}
        <SortableContext id="desk" items={deskFiles.map((f) => `file:${f.id}`)} strategy={rectSortingStrategy}>
          <DropArea id="desk" className="folders desk-surface">
            {loaded && deskFiles.length === 0 && (
              <p className="desk-empty">
                The desk is clear. Open a new case, or pull one out of a crate.
              </p>
            )}
            {deskFiles.map((f) => (
              <div key={f.id} className="folder-holder">
                <Folder
                  file={f}
                  place="desk"
                  crateLabel={crateById(f.crate_id)?.label}
                  justDragged={justDragged}
                  onRename={(t) => renameCase(f.id, t)}
                  onShred={() => shredCase(f.id)}
                  onFileAway={() => fileAway(f)}
                />
                {pickingFor === f.id && (
                  <CratePicker
                    crates={crates}
                    onPick={(id) => {
                      setPickingFor(null);
                      place(f.id, { kind: "crate", id });
                    }}
                    onNew={async (label) => {
                      setPickingFor(null);
                      const c = await newCrate(label);
                      // the new crate isn't in state yet when place() runs, so file it directly
                      if (c) {
                        await saveFiles(
                          files.map((x) => (x.id === f.id ? { ...x, on_desk: false, crate_id: c.id, crate_order: 0 } : x))
                        );
                      }
                    }}
                    onCancel={() => setPickingFor(null)}
                  />
                )}
              </div>
            ))}
          </DropArea>
        </SortableContext>

        {/* ---------- The archive: crates on a shelf ---------- */}
        <div className="archive-head">
          <h2>The Archive</h2>
          <button onClick={() => newCrate()}>+ New Crate</button>
          {loaded && !hasDemo && (
            <button className="demo-btn" onClick={addDemo} disabled={loadingDemo}>
              {loadingDemo ? "Filing demo cases…" : "Load demo cases"}
            </button>
          )}
        </div>

        <SortableContext id="shelf" items={crates.map((c) => `crate:${c.id}`)} strategy={horizontalListSortingStrategy}>
          <div className="shelf">
            {loaded && crates.length === 0 && (
              <p className="desk-empty">No crates yet. Make one, then drag finished cases into it.</p>
            )}
            {crates.map((c) => (
              <CrateBox
                key={c.id}
                crate={c}
                files={filesIn(c.id)}
                open={openCrate === c.id}
                justDragged={justDragged}
                draggingFile={Boolean(draggingFile)}
                onToggle={() => setOpenCrate((o) => (o === c.id ? null : c.id))}
                onRename={(label) => relabelCrate(c.id, label)}
                onRemove={() => removeCrate(c.id)}
              />
            ))}
          </div>
        </SortableContext>

        {/* ---------- An open crate: flip through what's inside ---------- */}
        {opened && (
          <section className="drawer">
            <div className="drawer-head">
              <h3>Inside: {opened.label}</h3>
              <button onClick={() => setOpenCrate(null)}>Close crate</button>
            </div>
            <SortableContext id="drawer" items={filesIn(opened.id).map((f) => `file:${f.id}`)} strategy={rectSortingStrategy}>
              <DropArea id="drawer" className="folders drawer-files">
                {filesIn(opened.id).length === 0 && (
                  <p className="desk-empty">This crate is empty. Drag folders from the desk into it.</p>
                )}
                {filesIn(opened.id).map((f) => (
                  <div key={f.id} className="folder-holder">
                    <Folder
                      file={f}
                      place="crate"
                      justDragged={justDragged}
                      onRename={(t) => renameCase(f.id, t)}
                      onShred={() => shredCase(f.id)}
                      onPullOut={() => place(f.id, { kind: "desk" })}
                    />
                  </div>
                ))}
              </DropArea>
            </SortableContext>
          </section>
        )}

        {/* The copy that follows the cursor while dragging */}
        <DragOverlay dropAnimation={null}>
          {draggingFile && (
            <div className="drag-ghost">
              <FolderFace file={draggingFile} small={!isOnDesk(draggingFile)} />
            </div>
          )}
          {draggingCrate && (
            <div className="drag-ghost">
              <CrateFace crate={draggingCrate} files={filesIn(draggingCrate.id)} />
            </div>
          )}
        </DragOverlay>
      </DndContext>
    </main>
  );
}

// A little slip for choosing a crate, for files that don't have one yet
function CratePicker({
  crates,
  onPick,
  onNew,
  onCancel,
}: {
  crates: Crate[];
  onPick: (id: string) => void;
  onNew: (label: string) => void;
  onCancel: () => void;
}) {
  const [label, setLabel] = useState("");
  return (
    <div className="crate-picker" onPointerDown={(e) => e.stopPropagation()}>
      <p>File it in which crate?</p>
      {crates.map((c) => (
        <button key={c.id} onClick={() => onPick(c.id)}>{c.label}</button>
      ))}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (label.trim()) onNew(label.trim());
        }}
      >
        <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Or a new crate..." autoFocus />
      </form>
      <button className="cancel" onClick={onCancel}>Cancel</button>
    </div>
  );
}

export default function Dashboard() {
  if (!supabaseConfigured()) {
    return (
      <main className="desk-page">
        <p className="error">
          Missing Supabase keys. Copy .env.local.example to .env.local, fill it in, then restart npm run dev.
        </p>
      </main>
    );
  }
  return <DashboardInner />;
}
