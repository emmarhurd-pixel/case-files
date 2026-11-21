# Case Files

A desktop-first web app for going down rabbit holes. Each rabbit hole is a case file of notes, sources, images and PDFs, viewable as a typed case report or as a corkboard where evidence is tied together with red string and every string can hold a theory.

**Stack:** Next.js 16 · React 19 · Supabase · React Flow (corkboard)

## Setup (Windows + Git Bash works fine)

1. **Install:** `npm install`
2. **Make a Supabase project** at supabase.com (the free tier is plenty).
3. **Run the schema:** open the SQL Editor in Supabase, paste in `supabase/schema.sql`, and run it. Then do the same with `supabase/storage.sql`, which creates the `evidence` bucket for photos and PDFs.
4. **Add your keys:** `cp .env.local.example .env.local`, then fill in the URL and anon (publishable) key from Project Settings > API.
5. **Run:** `npm run dev` and open http://localhost:3000

## What works right now

- **The desk:** create case files and open them (crates replace this in step 5)
- **The corkboard:** pin leads, drag them around (positions are saved), and click a card to edit it as a note or a source with an optional pasted copy
- **Red string:** drag from one push pin to another to tie two cards together. Strings sag naturally, and clicking one opens a theory slip. Strings with a theory get a THEORY tag.

## Build order

1. ~~Schema + case file list~~
2. Entries + uploads (images and PDFs via Supabase Storage)
3. ~~Board: cards, positions, red string, theories~~ (first pass done)
4. Case report view (TipTap) + references between entries
5. Dashboard: crates, drag-and-drop (dnd-kit), pull out to the desk / file away
6. Theme polish + demo crate for the portfolio

## Project layout

```
app/page.tsx              the desk (temporary list)
app/case/[id]/page.tsx    a single case
components/Board.tsx      corkboard, data loading, edit panels
components/EntryCard.tsx  cards + push pins
components/RedStringEdge.tsx  sagging red string
app/globals.css           theme tokens + all case-file styling
lib/                      Supabase client + types
supabase/schema.sql       database
supabase/storage.sql      file storage for photos + PDFs
```

## Notes

- No login in v1. Everything is owned by `DEMO_OWNER_ID` in `lib/supabase.ts`, and row level security is off. Don't put real private data in a project with RLS off. Turning on auth in v2 means swapping that constant for the signed-in user and adding RLS policies.
- All colors, fonts and textures are CSS variables under `[data-theme="case-file"]`, so the field journal theme can be added later as a second block.
