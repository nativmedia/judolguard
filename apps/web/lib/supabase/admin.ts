import "server-only";
import { createClient } from "@supabase/supabase-js";
import { envAdmin } from "@/lib/env";

/**
 * Klien service role: MELEWATI RLS. Hanya untuk route handler/server action yang sudah
 * memeriksa kepemilikan, mis. menyimpan channel dan token terenkripsi. Jangan pernah
 * diimpor dari komponen klien (dijaga oleh "server-only").
 */
export function buatSupabaseAdmin() {
  const env = envAdmin();
  return createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
