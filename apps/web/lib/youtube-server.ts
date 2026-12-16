import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { EntriKuota, KonfigurasiOAuth, PenyimpananKuota, RingkasanKuota } from "@judolguard/youtube";
import { envOAuth } from "@/lib/env";

export const JALUR_CALLBACK_YOUTUBE = "/api/youtube/callback";
export const COOKIE_STATE_OAUTH = "jg_oauth_state";

export function konfigurasiOAuth(): KonfigurasiOAuth {
  const env = envOAuth();
  return {
    clientId: env.GOOGLE_CLIENT_ID,
    clientSecret: env.GOOGLE_CLIENT_SECRET,
    redirectUri: `${env.APP_URL}${JALUR_CALLBACK_YOUTUBE}`,
  };
}

/**
 * Buku kuota YouTube lewat Supabase (service role). Logikanya sama dengan worker:
 * fungsi SQL pesan_kuota/tandai_kuota_habis. Lihat docs/keputusan/0003.
 */
export function penyimpananKuotaSupabase(admin: SupabaseClient): PenyimpananKuota {
  return {
    async pesan(hariPt, unit, batasHarian, batasEfektif) {
      const { data, error } = await admin.rpc("pesan_kuota", {
        p_hari: hariPt,
        p_unit: unit,
        p_batas: batasHarian,
        p_batas_efektif: batasEfektif,
      });
      if (error) throw new Error(`Gagal memesan kuota: ${error.message}`);
      return data === true;
    },
    async catat(e: EntriKuota) {
      const { error } = await admin.from("quota_ledger").insert({
        hari_pt: e.hariPt,
        method: e.method,
        unit: e.unit,
        channel_id: e.channelId,
        prioritas: e.prioritas,
        sukses: e.sukses,
        kode_error: e.kodeError,
      });
      if (error) console.error("[kuota] gagal mencatat ledger:", error.message);
    },
    async tandaiHabis(hariPt, batasHarian) {
      await admin.rpc("tandai_kuota_habis", { p_hari: hariPt, p_batas: batasHarian });
    },
    async ringkasan(hariPt, batasHarian): Promise<RingkasanKuota> {
      const { data } = await admin
        .from("quota_harian")
        .select("terpakai, batas, habis_at")
        .eq("hari_pt", hariPt)
        .maybeSingle();
      return {
        hariPt,
        terpakai: (data?.terpakai as number | undefined) ?? 0,
        batas: (data?.batas as number | undefined) ?? batasHarian,
        habis: !!data?.habis_at,
      };
    },
  };
}
