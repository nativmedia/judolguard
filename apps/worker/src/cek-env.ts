/**
 * Pemeriksa konfigurasi .env untuk mode sungguhan (bukan demo). Dijalankan dengan `pnpm cek:env`.
 *
 * Dua tahap:
 *   1. format  : setiap variabel diisi dan bentuknya masuk akal (tanpa internet)
 *   2. online  : database tersambung dan skema terpasang, secret key Supabase diterima,
 *                login Google di Supabase aktif dan lengkap (Client ID + secret, coba mulai login),
 *                Client ID/secret Google dikenali, Jev menjawab
 *
 * Laporan hanya memuat NAMA variabel, status, dan petunjuk. Nilai variabel tidak pernah dicetak,
 * dan pesan galat dari server luar tidak diteruskan apa adanya (bisa memuat potongan rahasia).
 */
import { z } from "zod";
import { analisis, buatKlienJev, JevError, PENGATURAN_BAWAAN } from "@judolguard/core";
import { bacaKunci } from "@judolguard/youtube";
import { lengkapiDatabaseUrl, masalahDatabaseUrl } from "./env.js";

export type StatusCek = "ok" | "gagal" | "peringatan" | "lewati";

export interface HasilCek {
  nama: string;
  status: StatusCek;
  /** Petunjuk berbahasa Indonesia. Tidak pernah memuat nilai variabel. */
  pesan?: string;
}

type Env = Record<string, string | undefined>;

const kosong = (v: string | undefined): boolean => !v || v.trim() === "";
const ok = (nama: string, pesan?: string): HasilCek => ({ nama, status: "ok", pesan });
const gagal = (nama: string, pesan: string): HasilCek => ({ nama, status: "gagal", pesan });
const peringatan = (nama: string, pesan: string): HasilCek => ({ nama, status: "peringatan", pesan });
const lewati = (nama: string, pesan: string): HasilCek => ({ nama, status: "lewati", pesan });

function urlValid(v: string | undefined): URL | null {
  if (!v) return null;
  try {
    const u = new URL(v.trim());
    return u.protocol === "http:" || u.protocol === "https:" ? u : null;
  } catch {
    return null;
  }
}

/** Peran (role) di dalam JWT Supabase lama (anon/service_role), atau null bila bukan JWT. */
export function peranJwt(kunci: string): string | null {
  const bagian = kunci.split(".");
  if (bagian.length !== 3 || !kunci.startsWith("eyJ")) return null;
  try {
    const isi: unknown = JSON.parse(Buffer.from(bagian[1] ?? "", "base64url").toString("utf8"));
    const r = z.object({ role: z.string() }).safeParse(isi);
    return r.success ? r.data.role : null;
  } catch {
    return null;
  }
}

/** URL database yang sudah dilengkapi kata sandi, atau null bila belum bisa dipakai. */
function urlDatabase(env: Env): string | null {
  if (kosong(env.DATABASE_URL)) return null;
  const url = lengkapiDatabaseUrl(env.DATABASE_URL!.trim(), kosong(env.SUPABASE_DB_PASSWORD) ? undefined : env.SUPABASE_DB_PASSWORD);
  return masalahDatabaseUrl(url) ? null : url;
}

// --- Tahap 1: format -----------------------------------------------------------

export function cekFormat(env: Env): HasilCek[] {
  const hasil: HasilCek[] = [];

  // Supabase
  hasil.push(
    urlValid(env.NEXT_PUBLIC_SUPABASE_URL)
      ? ok("NEXT_PUBLIC_SUPABASE_URL")
      : gagal("NEXT_PUBLIC_SUPABASE_URL", "isi dengan URL project Supabase (https://<id>.supabase.co)"),
  );

  const anon = env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";
  if (!anon) hasil.push(gagal("NEXT_PUBLIC_SUPABASE_ANON_KEY", "isi dengan Publishable key Supabase"));
  else if (anon.startsWith("sb_secret_") || peranJwt(anon) === "service_role")
    hasil.push(gagal("NEXT_PUBLIC_SUPABASE_ANON_KEY", "ini kunci RAHASIA dan akan terlihat di browser: ganti dengan Publishable key"));
  else hasil.push(ok("NEXT_PUBLIC_SUPABASE_ANON_KEY"));

  const servis = env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";
  if (!servis) hasil.push(gagal("SUPABASE_SERVICE_ROLE_KEY", "isi dengan Secret key Supabase (sb_secret_...), lihat panduan langkah 2"));
  else if (servis.startsWith("sb_publishable_") || servis === anon)
    hasil.push(gagal("SUPABASE_SERVICE_ROLE_KEY", "ini Publishable key: yang dibutuhkan Secret key (sb_secret_...)"));
  else if (peranJwt(servis) !== null && peranJwt(servis) !== "service_role")
    hasil.push(gagal("SUPABASE_SERVICE_ROLE_KEY", "ini kunci anon: yang dibutuhkan Secret key (sb_secret_...) atau service_role"));
  else if (!servis.startsWith("sb_secret_") && peranJwt(servis) === null)
    hasil.push(peringatan("SUPABASE_SERVICE_ROLE_KEY", "bentuknya tidak dikenal: Secret key biasanya diawali sb_secret_"));
  else hasil.push(ok("SUPABASE_SERVICE_ROLE_KEY"));

  if (kosong(env.DATABASE_URL)) {
    hasil.push(gagal("DATABASE_URL", "tempel URI dari Supabase > Connect > Session pooler"));
  } else {
    const url = lengkapiDatabaseUrl(env.DATABASE_URL!.trim(), kosong(env.SUPABASE_DB_PASSWORD) ? undefined : env.SUPABASE_DB_PASSWORD);
    const masalah = masalahDatabaseUrl(url);
    if (masalah) hasil.push(gagal("DATABASE_URL", masalah));
    else if (/^db\.[a-z0-9]+\.supabase\.co$/i.test(new URL(url).hostname))
      hasil.push(
        peringatan(
          "DATABASE_URL",
          "ini koneksi langsung (hanya IPv6). Bila database gagal tersambung, ganti dengan URI Session pooler",
        ),
      );
    else hasil.push(ok("DATABASE_URL"));
  }

  // Google OAuth
  const clientId = env.GOOGLE_CLIENT_ID?.trim() ?? "";
  if (!clientId) hasil.push(gagal("GOOGLE_CLIENT_ID", "isi dengan Client ID dari Google Cloud, lihat panduan langkah 1"));
  else if (!clientId.endsWith(".apps.googleusercontent.com"))
    hasil.push(gagal("GOOGLE_CLIENT_ID", "Client ID Google selalu diakhiri .apps.googleusercontent.com"));
  else hasil.push(ok("GOOGLE_CLIENT_ID"));

  const secret = env.GOOGLE_CLIENT_SECRET?.trim() ?? "";
  if (!secret) hasil.push(gagal("GOOGLE_CLIENT_SECRET", "isi dengan Client secret dari Google Cloud, lihat panduan langkah 1"));
  else if (!secret.startsWith("GOCSPX-"))
    hasil.push(peringatan("GOOGLE_CLIENT_SECRET", "Client secret Google biasanya diawali GOCSPX-: pastikan tidak tertukar"));
  else hasil.push(ok("GOOGLE_CLIENT_SECRET"));

  try {
    bacaKunci(env.TOKEN_ENC_KEY);
    hasil.push(ok("TOKEN_ENC_KEY"));
  } catch {
    hasil.push(gagal("TOKEN_ENC_KEY", "harus 32 byte base64. Buat dengan: openssl rand -base64 32"));
  }

  hasil.push(
    kosong(env.OPENCODE_API_KEY) ? gagal("OPENCODE_API_KEY", "isi dengan API key OpenCode Go") : ok("OPENCODE_API_KEY"),
  );

  // Web
  hasil.push(urlValid(env.APP_URL) ? ok("APP_URL") : gagal("APP_URL", "isi dengan alamat aplikasi, mis. http://localhost:3000"));
  hasil.push(
    env.JUDOLGUARD_DEMO?.trim() === "1"
      ? gagal("JUDOLGUARD_DEMO", "masih 1 (mode demo): kosongkan agar memakai data sungguhan")
      : ok("JUDOLGUARD_DEMO", "mode demo mati"),
  );
  hasil.push(
    kosong(env.KONTAK_EMAIL)
      ? peringatan("KONTAK_EMAIL", "kosong: halaman Privasi tidak menampilkan alamat kontak. Boleh diisi nanti")
      : ok("KONTAK_EMAIL"),
  );
  return hasil;
}

// --- Tahap 2: online -------------------------------------------------------------

export interface DepsCekOnline {
  fetch: typeof fetch;
  /** Sambung ke database dan periksa tabel JudolGuard ada. Melempar bila gagal tersambung. */
  cekDatabase: (url: string) => Promise<{ adaSkema: boolean }>;
}

const KODE_TAK_TERJANGKAU = new Set(["ENOTFOUND", "ENETUNREACH", "EHOSTUNREACH", "EAI_AGAIN", "ECONNREFUSED", "ETIMEDOUT", "CONNECT_TIMEOUT"]);

/** Terjemahkan galat koneksi Postgres ke petunjuk. Tidak menyalin pesan aslinya. */
export function pesanGalatDatabase(e: unknown): string {
  const kode = (e as { code?: unknown })?.code;
  const teks = String((e as { message?: unknown })?.message ?? "");
  if (kode === "28P01" || /password authentication failed/i.test(teks))
    return "kata sandi database salah: reset kata sandi di Supabase lalu isi ulang SUPABASE_DB_PASSWORD";
  if (/tenant or user not found/i.test(teks))
    return "nama pengguna di URI tidak cocok: salin ulang URI dari Connect > Session pooler apa adanya";
  if (typeof kode === "string" && KODE_TAK_TERJANGKAU.has(kode))
    return `server database tidak terjangkau dari komputer ini (${kode}): pakai URI Session pooler (port 5432)`;
  return `gagal tersambung ke database${typeof kode === "string" ? ` (${kode})` : ""}`;
}

async function cekDatabase(env: Env, deps: DepsCekOnline): Promise<HasilCek> {
  const nama = "Database Supabase";
  const url = urlDatabase(env);
  if (!url) return lewati(nama, "perbaiki DATABASE_URL dulu");
  try {
    const { adaSkema } = await deps.cekDatabase(url);
    return adaSkema ? ok(nama, "tersambung, tabel JudolGuard ada") : gagal(nama, "tersambung, tetapi tabel JudolGuard belum ada: skema belum dipasang");
  } catch (e) {
    return gagal(nama, pesanGalatDatabase(e));
  }
}

async function cekKunciServis(env: Env, deps: DepsCekOnline, formatOk: boolean): Promise<HasilCek> {
  const nama = "Secret key Supabase";
  if (!formatOk) return lewati(nama, "perbaiki NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY dulu");
  const dasar = env.NEXT_PUBLIC_SUPABASE_URL!.trim().replace(/\/+$/, "");
  const kunci = env.SUPABASE_SERVICE_ROLE_KEY!.trim();
  // Kunci baru (sb_secret_) cukup di header apikey; JWT lama juga dikirim sebagai Bearer.
  const headers: Record<string, string> = { apikey: kunci };
  if (kunci.startsWith("eyJ")) headers.Authorization = `Bearer ${kunci}`;
  try {
    // Tabel plans hanya bisa dibaca service_role tanpa sesi login: anon/publishable ditolak.
    const res = await deps.fetch(`${dasar}/rest/v1/plans?select=id&limit=1`, { headers });
    if (res.ok) {
      const isi: unknown = await res.json();
      return Array.isArray(isi) && isi.length > 0 ? ok(nama, "diterima") : gagal(nama, "diterima, tetapi data paket kosong: skema belum dipasang lengkap");
    }
    if (res.status === 401 || res.status === 403) return gagal(nama, "ditolak: salin ulang Secret key (sb_secret_...) dari project yang sama");
    if (res.status === 404) return gagal(nama, "tabel tidak ditemukan: skema belum dipasang");
    return gagal(nama, `Supabase menjawab HTTP ${res.status}`);
  } catch {
    return gagal(nama, "tidak bisa menghubungi Supabase: periksa internet dan NEXT_PUBLIC_SUPABASE_URL");
  }
}

const PengaturanAuthSchema = z.object({ external: z.record(z.unknown()).optional() });

async function cekLoginGoogle(env: Env, deps: DepsCekOnline, formatOk: boolean): Promise<HasilCek> {
  const nama = "Login Google di Supabase";
  if (!formatOk) return lewati(nama, "perbaiki NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY dulu");
  const dasar = env.NEXT_PUBLIC_SUPABASE_URL!.trim().replace(/\/+$/, "");
  try {
    const res = await deps.fetch(`${dasar}/auth/v1/settings`, { headers: { apikey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY!.trim() } });
    if (!res.ok) return gagal(nama, `Supabase menjawab HTTP ${res.status}: periksa NEXT_PUBLIC_SUPABASE_ANON_KEY`);
    const r = PengaturanAuthSchema.safeParse(await res.json());
    if (!r.success) return peringatan(nama, "jawaban Supabase tidak dikenali");
    if (r.data.external?.google !== true)
      return gagal(nama, "belum aktif: Supabase > Authentication > Sign In / Providers > Google, isi Client ID dan secret, simpan");
    return await cobaMulaiLoginGoogle(env, deps, dasar);
  } catch {
    return gagal(nama, "tidak bisa menghubungi Supabase: periksa internet dan NEXT_PUBLIC_SUPABASE_URL");
  }
}

const GalatAuthSchema = z.object({ msg: z.string().optional() });

/**
 * `/auth/v1/settings` hanya memberi tahu provider Google "aktif". Supabase baru memeriksa Client ID dan
 * secret-nya saat login dimulai (ValidateOAuth di supabase/auth: "missing OAuth secret"), jadi kita mulai
 * login tanpa mengikuti pengalihan: 302 ke accounts.google.com berarti lengkap. Pesan server tidak disalin.
 */
async function cobaMulaiLoginGoogle(env: Env, deps: DepsCekOnline, dasar: string): Promise<HasilCek> {
  const nama = "Login Google di Supabase";
  const res = await deps.fetch(`${dasar}/auth/v1/authorize?provider=google`, {
    redirect: "manual",
    headers: { apikey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY!.trim() },
  });
  if (res.status >= 300 && res.status < 400) {
    let tujuan: URL | undefined;
    try {
      tujuan = new URL(res.headers.get("location") ?? "");
    } catch {
      tujuan = undefined;
    }
    if (tujuan?.hostname !== "accounts.google.com") return peringatan(nama, "aktif, tetapi Supabase tidak mengarahkan ke halaman login Google");
    const idEnv = env.GOOGLE_CLIENT_ID?.trim();
    if (idEnv && tujuan.searchParams.get("client_id") !== idEnv)
      return gagal(nama, "Client ID di Supabase berbeda dengan GOOGLE_CLIENT_ID: samakan di Supabase > Sign In / Providers > Google, simpan");
    return ok(nama, "aktif, Client ID dan secret sudah diisi");
  }
  const g = GalatAuthSchema.safeParse(await res.json().catch(() => ({})));
  const msg = g.success ? (g.data.msg ?? "") : "";
  if (msg.includes("missing OAuth secret"))
    return gagal(
      nama,
      "Client Secret belum diisi di Supabase: Sign In / Providers > Google, tempel nilai GOOGLE_CLIENT_SECRET di kolom Client Secret (for OAuth), simpan",
    );
  if (msg.includes("missing OAuth client ID"))
    return gagal(nama, "Client ID belum diisi di Supabase: Sign In / Providers > Google, isi kolom Client IDs dengan GOOGLE_CLIENT_ID, simpan");
  return gagal(nama, `Supabase menolak memulai login Google (HTTP ${res.status}): periksa isian provider Google di Supabase`);
}

const GalatTokenSchema = z.object({ error: z.string() });

async function cekKlienGoogle(env: Env, deps: DepsCekOnline, formatOk: boolean): Promise<HasilCek> {
  const nama = "Client ID & secret Google";
  if (!formatOk) return lewati(nama, "perbaiki GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET dulu");
  // Tukar refresh token palsu: Google menjawab invalid_grant bila client dikenali dan secret benar,
  // invalid_client bila Client ID tidak ada atau secret salah. Tidak ada akun yang tersentuh.
  const body = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID!.trim(),
    client_secret: env.GOOGLE_CLIENT_SECRET!.trim(),
    grant_type: "refresh_token",
    refresh_token: "pemeriksaan-judolguard-bukan-token",
  });
  try {
    const res = await deps.fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
    const r = GalatTokenSchema.safeParse(await res.json().catch(() => null));
    const kode = r.success ? r.data.error : null;
    if (kode === "invalid_grant") return ok(nama, "dikenali Google");
    if (kode === "invalid_client")
      return gagal(nama, "ditolak Google: Client ID atau Client secret salah, atau client sudah dihapus");
    return peringatan(nama, `jawaban Google tidak terduga (HTTP ${res.status}${kode ? `, ${kode}` : ""})`);
  } catch {
    return gagal(nama, "tidak bisa menghubungi Google: periksa internet");
  }
}

async function cekJev(env: Env, deps: DepsCekOnline, formatOk: boolean): Promise<HasilCek> {
  const nama = "Jev (OpenCode Go)";
  if (!formatOk) return lewati(nama, "isi OPENCODE_API_KEY dulu");
  const klien = buatKlienJev({
    apiKey: env.OPENCODE_API_KEY!.trim(),
    url: kosong(env.JEV_BASE_URL) ? undefined : env.JEV_BASE_URL!.trim(),
    model: kosong(env.JEV_MODEL) ? undefined : env.JEV_MODEL!.trim(),
    fetch: deps.fetch,
    maksUlang: 1,
    timeoutMs: 20_000,
  });
  try {
    await analisis(
      { jenis: "komentar", teks: "Videonya bermanfaat banget, makasih tutorialnya", penulis: { namaTampilan: "Penonton" } },
      { klien, pengaturan: PENGATURAN_BAWAAN },
    );
    return ok(nama, `menjawab (model ${klien.model})`);
  } catch (e) {
    if (!(e instanceof JevError)) return gagal(nama, "gagal memproses jawaban Jev");
    if (e.status === 401 || e.status === 403) return gagal(nama, "OPENCODE_API_KEY ditolak: salin ulang API key OpenCode Go");
    if (e.status === 429) return peringatan(nama, "kena batas pemakaian OpenCode Go: coba lagi beberapa menit lagi");
    if (e.status === null) return gagal(nama, "tidak bisa menghubungi opencode.ai: periksa internet");
    return gagal(nama, `Jev menolak permintaan (HTTP ${e.status})`);
  }
}

export async function cekOnline(env: Env, format: HasilCek[], deps: DepsCekOnline): Promise<HasilCek[]> {
  const lulus = (...nama: string[]) => nama.every((n) => format.find((h) => h.nama === n)?.status !== "gagal");
  return Promise.all([
    cekDatabase(env, deps),
    cekKunciServis(env, deps, lulus("NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY")),
    cekLoginGoogle(env, deps, lulus("NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY")),
    cekKlienGoogle(env, deps, lulus("GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET")),
    cekJev(env, deps, lulus("OPENCODE_API_KEY")),
  ]);
}

// --- Laporan -------------------------------------------------------------------

const LABEL: Record<StatusCek, string> = { ok: "[OK]     ", gagal: "[GAGAL]  ", peringatan: "[PERIKSA]", lewati: "[LEWATI] " };

/** Alamat yang harus didaftarkan di Google Cloud dan Supabase. Bukan rahasia. */
export function alamatPenting(env: Env): string[] {
  const app = urlValid(env.APP_URL)?.origin;
  const supa = urlValid(env.NEXT_PUBLIC_SUPABASE_URL)?.origin;
  const baris: string[] = [];
  if (supa || app) baris.push("Authorized redirect URIs di Google Cloud (Clients > Web application):");
  if (supa) baris.push(`  ${supa}/auth/v1/callback`);
  if (app) baris.push(`  ${app}/api/youtube/callback`);
  if (app) baris.push(`Redirect URLs di Supabase (Authentication > URL Configuration): ${app}/**`);
  return baris;
}

export function formatLaporan(bagian: Array<{ judul: string; hasil: HasilCek[] }>, catatan: string[] = []): string {
  const baris: string[] = [];
  for (const { judul, hasil } of bagian) {
    baris.push("", judul);
    for (const h of hasil) baris.push(`  ${LABEL[h.status]} ${h.nama}${h.pesan ? `: ${h.pesan}` : ""}`);
  }
  if (catatan.length) baris.push("", ...catatan);
  const semua = bagian.flatMap((b) => b.hasil);
  const nGagal = semua.filter((h) => h.status === "gagal").length;
  const nPeriksa = semua.filter((h) => h.status === "peringatan").length;
  baris.push(
    "",
    nGagal === 0
      ? `Siap untuk mode sungguhan${nPeriksa ? ` (${nPeriksa} hal sebaiknya diperiksa)` : ""}.`
      : `${nGagal} hal perlu diperbaiki sebelum mode sungguhan bisa dipakai.`,
  );
  return baris.join("\n");
}

export function adaGagal(hasil: HasilCek[]): boolean {
  return hasil.some((h) => h.status === "gagal");
}
