import { createClient, SupabaseClient } from "@supabase/supabase-js";

// v1 has no login, so everything belongs to one fixed "detective".
// When auth arrives in v2, replace this with the signed-in user's id.
export const DEMO_OWNER_ID = "00000000-0000-0000-0000-000000000001";

let client: SupabaseClient | null = null;

export function supabaseConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

// Created lazily so the build doesn't need env vars present.
export function supabase(): SupabaseClient {
  if (!client) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) {
      throw new Error(
        "Missing Supabase env vars. Copy .env.local.example to .env.local and fill it in."
      );
    }
    client = createClient(url, key);
  }
  return client;
}
