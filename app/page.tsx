"use client";

// Temporary desk: a plain spread of case files so you can get into
// cases while the board is built. Crates + drag-and-drop replace this
// in build step 5.

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase, DEMO_OWNER_ID } from "@/lib/supabase";
import RenameField from "@/components/RenameField";
import type { CaseFile } from "@/lib/types";

export default function DeskPage() {
  const [files, setFiles] = useState<CaseFile[]>([]);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  // The folder currently asking "are you sure?"
  const [confirming, setConfirming] = useState<string | null>(null);
  // The folder whose title is being edited
  const [renaming, setRenaming] = useState<string | null>(null);

  async function load() {
    try {
      const { data, error } = await supabase()
        .from("case_files")
        .select("*")
        .eq("owner_id", DEMO_OWNER_ID)
        .eq("on_desk", true)
        .order("created_at", { ascending: false });
      if (error) throw error;
      setFiles(data ?? []);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function openCase(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    const { error } = await supabase()
      .from("case_files")
      .insert({ owner_id: DEMO_OWNER_ID, title: title.trim() });
    if (error) return setError(error.message);
    setTitle("");
    load();
  }

  async function renameCase(id: string, newTitle: string) {
    setRenaming(null);
    setFiles((fs) => fs.map((f) => (f.id === id ? { ...f, title: newTitle } : f)));
    const { error } = await supabase().from("case_files").update({ title: newTitle }).eq("id", id);
    if (error) {
      setError(error.message);
      load(); // put the real title back
    }
  }

  async function shredCase(id: string) {
    // Cards and strings inside are removed by the database cascade.
    // (Once uploads exist in step 2, their files in Storage need deleting here too.)
    const { error } = await supabase().from("case_files").delete().eq("id", id);
    if (error) return setError(error.message);
    setConfirming(null);
    setFiles((fs) => fs.filter((f) => f.id !== id));
  }

  return (
    <main className="desk-page">
      {error && <p className="error">{error}</p>}
      <h1>The Desk</h1>

      <form className="new-case" onSubmit={openCase}>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Name a new case..."
        />
        <button type="submit">Open Case</button>
      </form>

      <div className="folders">
        {files.map((f) => (
          <div key={f.id} className="folder-wrap">
            {renaming === f.id ? (
              // While renaming, the folder isn't a link, so clicking the box doesn't open the case
              <div className="folder">
                <RenameField
                  initial={f.title}
                  className="label"
                  onSave={(t) => renameCase(f.id, t)}
                  onCancel={() => setRenaming(null)}
                />
                <span className="stamp">OPEN</span>
              </div>
            ) : (
              <Link href={`/case/${f.id}`} className="folder">
                <span className="label">{f.title}</span>
                <span className="stamp">OPEN</span>
              </Link>
            )}

            {confirming === f.id ? (
              <div className="shred-confirm">
                <p>Shred this case? Every card and string inside goes with it.</p>
                <div className="actions">
                  <button className="danger" onClick={() => shredCase(f.id)}>Shred</button>
                  <button onClick={() => setConfirming(null)}>Keep</button>
                </div>
              </div>
            ) : (
              renaming !== f.id && (
                <div className="folder-tools">
                  <button title="Rename this case" onClick={() => setRenaming(f.id)}>
                    Rename
                  </button>
                  <button className="shred" title="Delete this case" onClick={() => setConfirming(f.id)}>
                    Shred
                  </button>
                </div>
              )
            )}
          </div>
        ))}
      </div>
    </main>
  );
}
