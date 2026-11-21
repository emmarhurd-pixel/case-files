import type { SupabaseClient } from "@supabase/supabase-js";
import type { Entry } from "./types";

// References are written in notes as [[Section Title]], like a wiki link.
// They're matched by title, ignoring capitals and extra spaces.
const REF = /\[\[([^\[\]\n]+?)\]\]/g;

const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

// The section a [[title]] points to (the earliest one in the report if
// two share a title), or undefined if nothing has that title.
export function resolve(title: string, entries: Entry[]): Entry | undefined {
  const t = norm(title);
  return [...entries].sort(byReportOrder).find((e) => norm(e.title) === t);
}

// Splits note text into plain text and references, for rendering links
export type Piece = { text: string } | { ref: string };
export function pieces(body: string): Piece[] {
  const out: Piece[] = [];
  let last = 0;
  for (const m of body.matchAll(REF)) {
    if (m.index! > last) out.push({ text: body.slice(last, m.index) });
    out.push({ ref: m[1].trim() });
    last = m.index! + m[0].length;
  }
  if (last < body.length) out.push({ text: body.slice(last) });
  return out;
}

// "[[The Hunter]] shows up again" -> "The Hunter shows up again" (for cards)
export const stripRefs = (body: string) => body.replace(REF, (_, t: string) => t.trim());

// Every section this entry's notes point to (no repeats, not itself)
export function referencedIds(entry: Entry, entries: Entry[]): string[] {
  const ids = new Set<string>();
  for (const p of pieces(entry.body)) {
    if ("ref" in p) {
      const target = resolve(p.ref, entries);
      if (target && target.id !== entry.id) ids.add(target.id);
    }
  }
  return [...ids];
}

// Report order: by notebook_order, then title so ties are stable
export function byReportOrder(a: Entry, b: Entry) {
  return a.notebook_order - b.notebook_order || a.title.localeCompare(b.title);
}

// The text to insert for a reference to an entry
export const refTo = (title: string) => `[[${title.trim()}]]`;

// After a section is renamed, rewrite [[Old Title]] to [[New Title]] in every
// other note in the case, so links keep working. Returns the changed entries.
export async function renameReferences(
  db: SupabaseClient,
  entries: Entry[],
  oldTitle: string,
  newTitle: string
): Promise<Entry[]> {
  if (norm(oldTitle) === norm(newTitle)) return [];
  const old = norm(oldTitle);
  const changed: Entry[] = [];
  for (const e of entries) {
    const body = e.body.replace(REF, (whole, t: string) => (norm(t) === old ? refTo(newTitle) : whole));
    if (body !== e.body) changed.push({ ...e, body });
  }
  const results = await Promise.all(
    changed.map((e) => db.from("entries").update({ body: e.body }).eq("id", e.id))
  );
  const failed = results.find((r) => r.error);
  if (failed?.error) throw new Error(`Renamed, but couldn't update some links: ${failed.error.message}`);
  return changed;
}

// Puts text into a textarea at the cursor (replacing any selection) and
// returns the new value, so the editor can store it and keep the cursor after it.
export function insertAtCursor(el: HTMLTextAreaElement, text: string): string {
  const { selectionStart: start, selectionEnd: end, value } = el;
  // Keep a space between the reference and a word right before it
  if (start > 0 && !/\s/.test(value[start - 1])) text = " " + text;
  const next = value.slice(0, start) + text + value.slice(end);
  requestAnimationFrame(() => {
    el.focus();
    el.setSelectionRange(start + text.length, start + text.length);
  });
  return next;
}
