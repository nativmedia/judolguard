"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { aadChannel, bacaKunci, cabutToken, dekripsiToken } from "@judolguard/youtube";
import { penggunaSaatIni } from "@/lib/auth";
import { COOKIE_CHANNEL } from "@/lib/data";
import type { HasilAksi } from "@/lib/data/tipe";
import { envApp, envOAuth, modeDemo } from "@/lib/env";
import { buatSupabaseAdmin } from "@/lib/supabase/admin";
import { buatSupabaseServer } from "@/lib/supabase/server";
import {
  AjukanAksiSchema,
  AturanKataSchema,
  AturanPenulisSchema,
  OnboardingSchema,
  PengaturanSchema,
  TautanVideoSchema,
  UuidSchema,
  jalurAman,
  uraiPenulis,
} from "@/lib/validasi";

const DEMO: HasilAksi = { ok: false, pesan: "Mode demo: perubahan tidak disimpan." };

function pesanZod(e: { issues: { message: string }[] }): string {
  return e.issues[0]?.message ?? "Masukan tidak valid";
}

function segarkanHalaman() {
  for (const p of ["/dasbor", "/aksi", "/review", "/pengaturan", "/cek-video"]) revalidatePath(p);
}

// ---------------------------------------------------------------- login

export async function masukGoogle(formData: FormData) {
  const lanjut = jalurAman(String(formData.get("lanjut") ?? ""));
  if (modeDemo()) redirect(lanjut);
  const sb = await buatSupabaseServer();
  const asal = envApp().APP_URL;
  const { data, error } = await sb.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${asal}/auth/callback?lanjut=${encodeURIComponent(lanjut)}` },
  });
  if (error || !data.url) redirect("/masuk?galat=login");
  redirect(data.url);
}

export async function keluar() {
  if (!modeDemo()) {
    const sb = await buatSupabaseServer();
    await sb.auth.signOut();
  }
  (await cookies()).delete(COOKIE_CHANNEL);
  redirect("/");
}

// ---------------------------------------------------------------- channel

export async function pilihChannel(channelId: string): Promise<HasilAksi> {
  const id = UuidSchema.safeParse(channelId);
  if (!id.success) return { ok: false, pesan: "Channel tidak valid" };
  (await cookies()).set(COOKIE_CHANNEL, id.data, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  segarkanHalaman();
  return { ok: true, pesan: "Channel dipilih" };
}

/** Cabut izin di Google, lalu hapus channel beserta seluruh datanya. */
export async function putuskanChannel(channelId: string): Promise<HasilAksi> {
  if (modeDemo()) return DEMO;
  const id = UuidSchema.safeParse(channelId);
  if (!id.success) return { ok: false, pesan: "Channel tidak valid" };
  const pengguna = await penggunaSaatIni();
  if (!pengguna) return { ok: false, pesan: "Sesi berakhir, silakan masuk lagi" };

  // Kepemilikan diperiksa lewat RLS: pengguna hanya bisa melihat channel miliknya.
  const sb = await buatSupabaseServer();
  const { data: milik } = await sb.from("channels").select("id").eq("id", id.data).maybeSingle();
  if (!milik) return { ok: false, pesan: "Channel tidak ditemukan" };

  const admin = buatSupabaseAdmin();
  const { data: rahasia } = await admin
    .from("channel_secrets")
    .select("refresh_token_enc")
    .eq("channel_id", id.data)
    .maybeSingle();
  if (rahasia?.refresh_token_enc) {
    try {
      const token = dekripsiToken(rahasia.refresh_token_enc as string, bacaKunci(envOAuth().TOKEN_ENC_KEY), aadChannel(id.data));
      await cabutToken(token);
    } catch {
      // Token rusak/kunci berganti: tetap lanjut menghapus data.
    }
  }
  const { error } = await admin.from("channels").delete().eq("id", id.data).eq("owner_id", pengguna.id);
  if (error) return { ok: false, pesan: "Gagal memutus channel. Coba lagi." };
  (await cookies()).delete(COOKIE_CHANNEL);
  segarkanHalaman();
  return { ok: true, pesan: "Channel diputus dan datanya dihapus." };
}

// ---------------------------------------------------------------- aksi moderasi

const PESAN_AKSI: Record<string, string> = {
  setujui: "disetujui (dibiarkan tampil)",
  hapus: "disembunyikan",
  hapus_ban: "disembunyikan permanen dan penulisnya diban",
  pulihkan: "dipulihkan",
  ban: "penulisnya diban",
};

/** Ajukan aksi dari web. Dieksekusi worker (juga saat mode uji coba, karena ini perintah langsung kreator). */
export async function ajukanAksi(ids: string[], aksi: string): Promise<HasilAksi> {
  if (modeDemo()) return DEMO;
  const r = AjukanAksiSchema.safeParse({ ids, aksi });
  if (!r.success) return { ok: false, pesan: pesanZod(r.error) };
  const sb = await buatSupabaseServer();
  const { data, error } = await sb.rpc("ajukan_aksi", { p_ids: r.data.ids, p_aksi: r.data.aksi });
  if (error) return { ok: false, pesan: "Gagal mengajukan aksi. Coba lagi." };
  const n = typeof data === "number" ? data : 0;
  segarkanHalaman();
  if (n === 0) return { ok: false, pesan: "Tidak ada komentar yang bisa diproses (mungkin sudah diproses)." };
  const lewati = r.data.ids.length - n;
  const status = r.data.aksi === "setujui" ? "" : " Diproses dalam beberapa detik.";
  return {
    ok: true,
    jumlah: n,
    pesan: `${n} komentar ${PESAN_AKSI[r.data.aksi]}.${status}${lewati > 0 ? ` ${lewati} dilewati.` : ""}`,
  };
}

// ---------------------------------------------------------------- pengaturan

export async function simpanPengaturan(channelId: string, masukan: unknown): Promise<HasilAksi> {
  if (modeDemo()) return DEMO;
  const id = UuidSchema.safeParse(channelId);
  const r = PengaturanSchema.safeParse(masukan);
  if (!id.success) return { ok: false, pesan: "Channel tidak valid" };
  if (!r.success) return { ok: false, pesan: pesanZod(r.error) };
  const sb = await buatSupabaseServer();
  const { data, error } = await sb
    .from("channel_settings")
    .update({ ...r.data, updated_at: new Date().toISOString() })
    .eq("channel_id", id.data)
    .select("channel_id");
  if (error || !data?.length) return { ok: false, pesan: "Gagal menyimpan pengaturan." };
  segarkanHalaman();
  return { ok: true, pesan: "Pengaturan disimpan." };
}

export async function selesaiOnboarding(channelId: string, masukan: unknown): Promise<HasilAksi> {
  if (modeDemo()) redirect("/dasbor");
  const id = UuidSchema.safeParse(channelId);
  const r = OnboardingSchema.safeParse(masukan);
  if (!id.success) return { ok: false, pesan: "Channel tidak valid" };
  if (!r.success) return { ok: false, pesan: pesanZod(r.error) };
  const sb = await buatSupabaseServer();
  const { data, error } = await sb
    .from("channel_settings")
    .update({ ...r.data, updated_at: new Date().toISOString() })
    .eq("channel_id", id.data)
    .select("channel_id");
  if (error || !data?.length) return { ok: false, pesan: "Gagal menyimpan pengaturan." };
  const { error: e2 } = await sb.from("channels").update({ onboarding_selesai: true }).eq("id", id.data);
  if (e2) return { ok: false, pesan: "Gagal menyelesaikan onboarding." };
  segarkanHalaman();
  redirect("/dasbor?baru=1");
}

// ---------------------------------------------------------------- aturan kata & penulis

export async function tambahAturanKata(channelId: string, masukan: unknown): Promise<HasilAksi> {
  if (modeDemo()) return DEMO;
  const id = UuidSchema.safeParse(channelId);
  const r = AturanKataSchema.safeParse(masukan);
  if (!id.success) return { ok: false, pesan: "Channel tidak valid" };
  if (!r.success) return { ok: false, pesan: pesanZod(r.error) };
  const sb = await buatSupabaseServer();
  const { error } = await sb.from("word_rules").insert({
    channel_id: id.data,
    ...r.data,
    bobot: r.data.jenis === "prafilter" ? "lemah" : "kuat",
  });
  if (error?.code === "23505") return { ok: false, pesan: "Aturan ini sudah ada." };
  if (error) return { ok: false, pesan: "Gagal menambah aturan." };
  revalidatePath("/pengaturan");
  return { ok: true, pesan: "Aturan ditambahkan. Berlaku untuk komentar berikutnya." };
}

export async function hapusAturanKata(ruleId: string): Promise<HasilAksi> {
  if (modeDemo()) return DEMO;
  const id = UuidSchema.safeParse(ruleId);
  if (!id.success) return { ok: false, pesan: "Aturan tidak valid" };
  const sb = await buatSupabaseServer();
  const { error } = await sb.from("word_rules").delete().eq("id", id.data);
  if (error) return { ok: false, pesan: "Gagal menghapus aturan." };
  revalidatePath("/pengaturan");
  return { ok: true, pesan: "Aturan dihapus." };
}

export async function tambahAturanPenulis(channelId: string, masukan: unknown): Promise<HasilAksi> {
  if (modeDemo()) return DEMO;
  const id = UuidSchema.safeParse(channelId);
  const r = AturanPenulisSchema.safeParse(masukan);
  if (!id.success) return { ok: false, pesan: "Channel tidak valid" };
  if (!r.success) return { ok: false, pesan: pesanZod(r.error) };
  const urai = uraiPenulis(r.data.nilai);
  const sb = await buatSupabaseServer();
  const { error } = await sb.from("author_rules").insert({
    channel_id: id.data,
    jenis: r.data.jenis,
    yt_author_channel_id: urai.yt_author_channel_id,
    nama: urai.nama ?? (r.data.catatan || null),
  });
  if (error?.code === "23505") return { ok: false, pesan: "Penulis ini sudah ada di daftar." };
  if (error) return { ok: false, pesan: "Gagal menambah penulis." };
  revalidatePath("/pengaturan");
  return { ok: true, pesan: "Penulis ditambahkan." };
}

export async function hapusAturanPenulis(ruleId: string): Promise<HasilAksi> {
  if (modeDemo()) return DEMO;
  const id = UuidSchema.safeParse(ruleId);
  if (!id.success) return { ok: false, pesan: "Aturan tidak valid" };
  const sb = await buatSupabaseServer();
  const { error } = await sb.from("author_rules").delete().eq("id", id.data);
  if (error) return { ok: false, pesan: "Gagal menghapus penulis." };
  revalidatePath("/pengaturan");
  return { ok: true, pesan: "Penulis dihapus dari daftar." };
}

// ---------------------------------------------------------------- cek video

const PESAN_CEK_VIDEO: Record<string, string> = {
  "42501": "Channel tidak ditemukan. Muat ulang halaman lalu coba lagi.",
  "22023": "ID video tidak valid.",
  "55000": "Channel perlu dihubungkan ulang dulu. Buka halaman Pengaturan.",
  "23505": "Video ini sedang diperiksa. Hasilnya muncul sebentar lagi.",
  "54000": "Batas 20 pemeriksaan video per 24 jam sudah tercapai. Coba lagi besok.",
};

/** Minta worker memeriksa semua komentar satu video. Kepemilikan dan batas harian diperiksa di database. */
export async function mintaPeriksaVideo(channelId: string, tautan: string): Promise<HasilAksi> {
  const id = UuidSchema.safeParse(channelId);
  const video = TautanVideoSchema.safeParse(tautan);
  if (!id.success) return { ok: false, pesan: "Channel tidak valid" };
  if (!video.success) return { ok: false, pesan: pesanZod(video.error) };
  if (modeDemo()) return { ok: false, pesan: "Mode demo: video tidak benar-benar diperiksa. Lihat contoh hasil di bawah." };
  const sb = await buatSupabaseServer();
  const { error } = await sb.rpc("minta_periksa_video", { p_channel: id.data, p_video: video.data });
  if (error) return { ok: false, pesan: PESAN_CEK_VIDEO[error.code ?? ""] ?? "Gagal meminta pemeriksaan. Coba lagi." };
  revalidatePath("/cek-video");
  return { ok: true, pesan: "Video masuk antrean. Hasilnya muncul di bawah dalam 1–2 menit." };
}
