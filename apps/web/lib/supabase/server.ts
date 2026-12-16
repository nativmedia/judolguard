import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { envSupabase } from "@/lib/env";

/** Klien Supabase atas nama pengguna yang masuk (RLS berlaku). Buat baru di setiap request. */
export async function buatSupabaseServer() {
  const env = envSupabase();
  const toko = await cookies();
  return createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return toko.getAll();
      },
      setAll(daftar) {
        try {
          for (const { name, value, options } of daftar) toko.set(name, value, options);
        } catch {
          // Dipanggil dari Server Component: cookie tidak bisa ditulis di sini.
          // Sesi tetap diperbarui oleh proxy.ts di request berikutnya.
        }
      },
    },
  });
}
