-- Case Files: v1 schema
-- Paste this into the Supabase SQL Editor and run it once.
-- Every table has owner_id from day one, so adding login later is
-- mostly a matter of turning on row level security policies.

create extension if not exists "pgcrypto";

-- Crates: user-labeled boxes that hold case files on the dashboard
create table if not exists crates (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null,
  label       text not null default 'Unlabeled Crate',
  position    integer not null default 0,
  created_at  timestamptz not null default now()
);

-- Case files: one per rabbit hole
create table if not exists case_files (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid not null,
  crate_id        uuid references crates(id) on delete set null,
  crate_order     integer not null default 0,
  on_desk         boolean not null default true,
  desk_position   integer not null default 0,
  title           text not null,
  theme           text not null default 'case-file',
  visibility      text not null default 'private'
                  check (visibility in ('private', 'shared', 'collab')),
  last_opened_at  timestamptz,
  created_at      timestamptz not null default now()
);

-- Entries: each one is both a case report section and a corkboard card
create table if not exists entries (
  id              uuid primary key default gen_random_uuid(),
  case_file_id    uuid not null references case_files(id) on delete cascade,
  type            text not null default 'note'
                  check (type in ('note', 'source', 'image', 'pdf')),
  title           text not null default 'Untitled',
  body            text not null default '',   -- plain text for now; TipTap JSON later
  url             text,                        -- sources
  saved_copy      text,                        -- optional pasted copy of a source
  file_path       text,                        -- images / pdfs in Supabase Storage
  notebook_order  integer not null default 0,
  board_x         double precision not null default 0,
  board_y         double precision not null default 0,
  created_at      timestamptz not null default now()
);

-- Connections: the red string between two entries, with a theory note
create table if not exists connections (
  id            uuid primary key default gen_random_uuid(),
  case_file_id  uuid not null references case_files(id) on delete cascade,
  from_entry    uuid not null references entries(id) on delete cascade,
  to_entry      uuid not null references entries(id) on delete cascade,
  theory_note   text not null default '',
  created_at    timestamptz not null default now()
);

create index if not exists entries_case_idx on entries(case_file_id);
create index if not exists connections_case_idx on connections(case_file_id);
create index if not exists case_files_crate_idx on case_files(crate_id);

-- v1 runs locally with no login, so row level security stays off.
-- In v2, enable RLS on each table and add policies like:
--   create policy "owners only" on case_files
--     for all using (owner_id = auth.uid());
alter table crates      disable row level security;
alter table case_files  disable row level security;
alter table entries     disable row level security;
alter table connections disable row level security;

-- Make sure the app's public key can reach these tables
-- (some newer Supabase projects don't grant this automatically).
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete
  on crates, case_files, entries, connections
  to anon, authenticated;
