import "server-only";
import { redirect } from "next/navigation";
import { modeDemo } from "@/lib/env";
import { buatSupabaseServer } from "@/lib/supabase/server";
import type { Pengguna } from "@/lib/data/tipe";

const PENGGUNA_DEMO: Pengguna = {
  id: "00000000-0000-4000-8000-0000000000aa",
  email: "demo@judolguard.id",
  nama: "Kreator Demo",
  avatarUrl: null,
};

/** Pengguna yang masuk, diverifikasi lewat getClaims (JWT diperiksa), atau null. */
export async function penggunaSaatIni(): Promise<Pengguna | null> {
  if (modeDemo()) return PENGGUNA_DEMO;
  const sb = await buatSupabaseServer();
  const { data } = await sb.auth.getClaims();
  const c = data?.claims;
  if (!c || typeof c.sub !== "string") return null;
  const meta = (c.user_metadata ?? {}) as Record<string, unknown>;
  const teks = (v: unknown) => (typeof v === "string" && v.length > 0 ? v : null);
  return {
    id: c.sub,
    email: teks(c.email),
    nama: teks(meta.full_name) ?? teks(meta.name),
    avatarUrl: teks(meta.avatar_url) ?? teks(meta.picture),
  };
}

export async function butuhPengguna(lanjut = "/dasbor"): Promise<Pengguna> {
  const p = await penggunaSaatIni();
  if (!p) redirect(`/masuk?lanjut=${encodeURIComponent(lanjut)}`);
  return p;
}
