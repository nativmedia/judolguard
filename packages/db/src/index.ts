/**
 * Tipe baris tabel Supabase dan pemetaan ke tipe paket core.
 * Dipakai bersama oleh apps/web dan apps/worker. Skema ada di supabase/migrations.
 */
import { PengaturanKebijakanSchema, type AturanKataInput, type PengaturanKebijakan } from "@judolguard/core";

export type StatusChannel = "active" | "revoked" | "no_permission" | "error";
export type ModeChannel = "auto" | "review" | "dry_run";
export type AksiKeputusan = "biarkan" | "review" | "hapus" | "hapus_ban";
export type StatusKeputusan =
  | "tercatat"
  | "menunggu_review"
  | "antre"
  | "dieksekusi"
  | "gagal"
  | "dipulihkan"
  | "disetujui";
export type StatusYouTube = "published" | "heldForReview" | "rejected";
export type AksiPengguna = "setujui" | "hapus" | "hapus_ban" | "pulihkan" | "ban";

export const VERSI_KEBIJAKAN = "2026-12-16.1";

export interface BarisChannel {
  id: string;
  owner_id: string;
  yt_channel_id: string;
  judul: string;
  handle: string | null;
  thumbnail_url: string | null;
  status: StatusChannel;
  status_pesan: string | null;
  status_berubah_at: string | null;
  onboarding_selesai: boolean;
  last_comment_poll_at: string | null;
  comment_cursor_published_at: string | null;
  last_thread_recheck_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface BarisPengaturan {
  channel_id: string;
  aktif: boolean;
  mode: ModeChannel;
  ambang_hapus: number;
  ambang_review: number;
  ambang_membahas: number;
  review_spam_lain: boolean;
  pantau_komentar: boolean;
  pantau_live: boolean;
  auto_ban: boolean;
  auto_ban_setelah: number;
  pakai_aturan_bawaan: boolean;
  updated_at: string;
}

export interface BarisAturanKata {
  id: string;
  channel_id: string;
  jenis: "prafilter" | "blocklist" | "allowlist";
  cocok: "persis" | "mengandung" | "regex";
  target: "teks" | "penulis";
  pola: string;
  bobot: "kuat" | "lemah";
  label: string | null;
  created_at: string;
}

export interface BarisAturanPenulis {
  id: string;
  channel_id: string;
  jenis: "allow" | "block";
  yt_author_channel_id: string | null;
  nama: string | null;
  created_at: string;
}

export interface BarisPesan {
  id: string;
  channel_id: string;
  sumber: "komentar" | "live_chat";
  yt_id: string;
  yt_parent_id: string | null;
  yt_video_id: string | null;
  author_channel_id: string | null;
  author_nama: string;
  author_handle: string | null;
  author_avatar_url: string | null;
  teks_asli: string;
  teks_normal: string;
  jejak: string[];
  prafilter: unknown;
  published_at: string | null;
  created_at: string;
}

export interface BarisKeputusan {
  id: string;
  message_id: string;
  channel_id: string;
  model: string | null;
  jawaban: unknown;
  promosi: number | null;
  membahas: number | null;
  kategori: string | null;
  kategori_prob: Record<string, number> | null;
  nama_akun: number | null;
  versi_kebijakan: string;
  mode: ModeChannel;
  aksi_kebijakan: AksiKeputusan;
  aksi: AksiKeputusan;
  alasan: string[];
  eksekusi: boolean;
  status: StatusKeputusan;
  target_yt: StatusYouTube | null;
  ban_penulis: boolean;
  status_yt: StatusYouTube | null;
  dieksekusi_at: string | null;
  error: string | null;
  percobaan: number;
  coba_lagi_at: string | null;
  ditinjau_oleh: string | null;
  ditinjau_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface BarisStatistikHarian {
  channel_id: string;
  hari: string;
  diperiksa: number;
  disembunyikan: number;
  dry_run_akan_dihapus: number;
  menunggu_review: number;
  dipulihkan: number;
}

/** Pengaturan tabel -> pengaturan kebijakan (tervalidasi zod). */
export function keKebijakan(p: BarisPengaturan): PengaturanKebijakan {
  return PengaturanKebijakanSchema.parse({
    mode: p.mode,
    ambangHapus: Number(p.ambang_hapus),
    ambangReview: Number(p.ambang_review),
    ambangMembahas: Number(p.ambang_membahas),
    autoBan: p.auto_ban,
    autoBanSetelah: p.auto_ban_setelah,
    reviewSpamLain: p.review_spam_lain,
  });
}

export function keAturanKata(r: Pick<BarisAturanKata, "id" | "jenis" | "cocok" | "target" | "pola" | "bobot" | "label">): AturanKataInput {
  return {
    id: r.id,
    jenis: r.jenis,
    cocok: r.cocok,
    target: r.target,
    pola: r.pola,
    bobot: r.bobot,
    label: r.label ?? undefined,
  };
}

/** Label Indonesia untuk antarmuka. */
export const LABEL_MODE: Record<ModeChannel, string> = {
  auto: "Hapus otomatis",
  review: "Review dulu",
  dry_run: "Uji coba (dry run)",
};

export const LABEL_STATUS_KEPUTUSAN: Record<StatusKeputusan, string> = {
  tercatat: "Dicatat",
  menunggu_review: "Menunggu review",
  antre: "Sedang diproses",
  dieksekusi: "Disembunyikan",
  gagal: "Gagal",
  dipulihkan: "Dipulihkan",
  disetujui: "Disetujui",
};

export const LABEL_ALASAN: Record<string, string> = {
  allowlist_penulis: "Penulis ada di daftar aman",
  blocklist_kreator: "Cocok dengan daftar blokir Anda",
  promosi_tinggi: "Promosi judol (yakin)",
  promosi_tinggi_tapi_membahas: "Mirip promosi tapi juga membahas judol",
  promosi_sedang: "Kemungkinan promosi judol",
  nama_akun_judol: "Nama akun mirip situs judol",
  spam_lain: "Spam lain (bukan judol)",
  di_bawah_ambang: "Di bawah ambang",
  auto_ban_pelanggaran: "Pelanggaran berulang (ban otomatis)",
  mode_review: "Mode review: menunggu keputusan Anda",
  mode_dry_run: "Mode uji coba: tidak dieksekusi",
};
