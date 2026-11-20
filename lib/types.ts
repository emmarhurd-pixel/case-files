export type EntryType = "note" | "source" | "image" | "pdf";

export interface CaseFile {
  id: string;
  owner_id: string;
  crate_id: string | null;
  on_desk: boolean;
  title: string;
  theme: string;
  last_opened_at: string | null;
  created_at: string;
}

export interface Entry {
  id: string;
  case_file_id: string;
  type: EntryType;
  title: string;
  body: string;
  url: string | null;
  saved_copy: string | null;
  file_path: string | null;
  notebook_order: number;
  board_x: number;
  board_y: number;
}

export interface Connection {
  id: string;
  case_file_id: string;
  from_entry: string;
  to_entry: string;
  theory_note: string;
}
