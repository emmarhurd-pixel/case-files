# Case Files

A desktop-first web app for going down rabbit holes. Each rabbit hole is a case file of notes, sources, images and PDFs, viewable as a typed case report or as a corkboard where evidence is tied together with red string and every string can hold a theory.

![The corkboard: index cards pinned to cork, tied together with red string](docs/screenshots/corkboard.jpg)

| The desk and the archive | The case report |
| --- | --- |
| ![Manila folders on a desk, with labeled cardboard crates on a shelf below](docs/screenshots/desk.jpg) | ![A typed case report with a contents list and cross-referenced sections](docs/screenshots/case-report.jpg) |

**Stack:** Next.js 16 · React 19 · TypeScript · Supabase (Postgres + Storage) · React Flow (corkboard) · dnd-kit (desk and crates)

## Setup (Windows + Git Bash works fine)

1. **Install:** `npm install`
2. **Make a Supabase project** at supabase.com (the free tier is plenty).
3. **Run the schema:** open the SQL Editor in Supabase, paste in `supabase/schema.sql`, and run it. Then do the same with `supabase/storage.sql`, which creates the `evidence` bucket for photos and PDFs.
4. **Add your keys:** `cp .env.local.example .env.local`, then fill in the URL and anon (publishable) key from Project Settings > API.
5. **Run:** `npm run dev` and open http://localhost:3000
6. **Try it:** click **Load demo cases** on the archive shelf for two fully worked example cases (the *Mary Celeste* and the *Voynich Manuscript*).

## What works right now

- **The desk and the archive:** cases you're working on sit on the desk; the rest are filed in labeled cardboard crates on a shelf. Drag folders to rearrange the desk, drop them on a crate to file them, open a crate to flip through it and drag (or pull) files back out. "File away" sends a file back to the crate it came from. Crates can be relabeled, rearranged and thrown out (their files go back on the desk). Cases can be renamed and shredded from either place.
- **The corkboard:** pin leads, drag them around (positions are saved), and click a card to edit it as a note or a source with an optional pasted copy. Long notes collapse behind "more" and stay open until closed.
- **Evidence:** add photos and PDFs with a button or by dragging files onto the board. Photos become polaroids (shrunk in the browser before upload, turned upright, GPS data removed) and PDFs become stapled documents. Both open in an in-app viewer.
- **Red string:** drag from one push pin to another to tie two cards together. Strings sag naturally, drape over the cards, and clicking one opens a theory slip. Strings with a theory get a THEORY tag.
- **Case report:** the same evidence as typed pages, in an order you choose. Write `[[Section Title]]` in any note (or use the Insert reference picker) to link sections. Links jump to the section, renaming a section updates every link to it, and each section lists its red strings and where it's mentioned. Linked cards get dotted threads on the corkboard automatically. Prints cleanly.

## Build order

1. ~~Schema + case file list~~
2. ~~Entries + uploads (images and PDFs via Supabase Storage)~~
3. ~~Board: cards, positions, red string, theories~~
4. ~~Case report view + references between entries~~ (plain text with `[[links]]`; rich text could come later)
5. ~~Dashboard: crates, drag-and-drop (dnd-kit), pull out to the desk / file away~~
6. ~~Theme polish + demo crate for the portfolio~~

## Up next (v2 and beyond)

- Logins, with row level security on every table and a private storage bucket
- Private, shareable and collaborative cases (live updates with Supabase Realtime)
- A second theme: the field journal, with margin scribbles and cipher text
- Theme-specific features for case files: evidence numbers, redactions, a suspect board
- Drawing directly in the app, and a mobile layout

## Project layout

```
app/page.tsx                    the desk + archive
components/desk/                dashboard: desk, crates, dragging (dnd-kit)
app/case/[id]/page.tsx          a case's corkboard
app/case/[id]/report/page.tsx   a case's report
components/Board.tsx            corkboard, data loading, edit panels, uploads
components/Report.tsx           case report: sections, editing, reordering
components/EntryCard.tsx        cards + push pins (notes, sources, polaroids, documents)
components/RedStringEdge.tsx    sagging red string, dotted reference threads
components/EvidenceViewer.tsx   full-size photo / PDF reader
app/globals.css                 theme tokens + all case-file styling
lib/references.ts               [[links]]: finding, matching, renaming
lib/storage.ts                  uploads, photo shrinking, file cleanup
lib/demo.ts                     the two demo cases
lib/                            Supabase client + types
supabase/schema.sql             database
supabase/storage.sql            file storage for photos + PDFs
```

## Notes

- No login in v1. Everything is owned by `DEMO_OWNER_ID` in `lib/supabase.ts`, and row level security is off. Don't put real private data in a project with RLS off. Turning on auth in v2 means swapping that constant for the signed-in user and adding RLS policies.
- All colors, fonts and textures are CSS variables under `[data-theme="case-file"]`, so the field journal theme can be added later as a second block.
