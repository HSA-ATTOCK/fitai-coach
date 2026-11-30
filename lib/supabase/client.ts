import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

import { makeOffline } from "@/lib/offline/offline";

let client: SupabaseClient | null = null;

export function createClient(): SupabaseClient {
  if (client) return client;

  const created = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
  // Pages are also drawn on the server, where nothing is kept.
  if (typeof window === "undefined") return created;

  client = makeOffline(created);
  return client;
}
