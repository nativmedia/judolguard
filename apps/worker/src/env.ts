import { z } from "zod";

/**
 * Penanda kata sandi pada connection string yang disalin apa adanya dari tombol Connect di Supabase.
 * Dashboard pernah memakai "[YOUR-PASSWORD]" dan kini "[YOUR-DATABASE-PASSWORD]" (dilihat 16 Des 2026).
 */
export const PENANDA_SANDI = ["[YOUR-DATABASE-PASSWORD]", "[YOUR-PASSWORD]"] as const;

const adaPenanda = (url: string): boolean => PENANDA_SANDI.some((p) => url.includes(p));

/**
 * Lengkapi DATABASE_URL: bila masih memuat penanda kata sandi, ganti dengan SUPABASE_DB_PASSWORD
 * (di-encode agar karakter khusus aman). Kreator cukup menempel connection string dan kata sandi
 * di dua baris terpisah, tanpa menyunting URL.
 */
export function lengkapiDatabaseUrl(url: string, sandi: string | undefined): string {
  if (!sandi || !adaPenanda(url)) return url;
  const aman = encodeURIComponent(sandi);
  return PENANDA_SANDI.reduce((u, p) => u.split(p).join(aman), url);
}

/** Masalah pada DATABASE_URL yang sudah dilengkapi, atau null bila tampak benar. Tidak pernah memuat nilainya. */
export function masalahDatabaseUrl(url: string): string | null {
  if (adaPenanda(url)) return "masih memuat penanda kata sandi [YOUR-...-PASSWORD]: isi SUPABASE_DB_PASSWORD";
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return "bukan connection string Postgres yang valid";
  }
  if (u.protocol !== "postgres:" && u.protocol !== "postgresql:") return "harus diawali postgresql://";
  // Pooler transaction mode (6543) tidak mendukung LISTEN dan sesi panjang yang dibutuhkan pg-boss.
  if (u.port === "6543") return "port 6543 (transaction pooler) tidak bisa dipakai worker: pilih Session pooler (port 5432)";
  return null;
}

const EnvSchema = z.object({
  /**
   * Koneksi Postgres session mode (port 5432): koneksi langsung, atau Session pooler Supabase bila jaringan
   * hanya IPv4. Bukan pooler transaction mode (6543): LISTEN dan pg-boss membutuhkan sesi.
   */
  DATABASE_URL: z.string().min(1, "DATABASE_URL wajib diisi"),
  /** Opsional: kata sandi database untuk mengganti penanda [YOUR-DATABASE-PASSWORD] / [YOUR-PASSWORD] di DATABASE_URL. */
  SUPABASE_DB_PASSWORD: z.string().optional(),
  OPENCODE_API_KEY: z.string().min(1, "OPENCODE_API_KEY wajib diisi"),
  JEV_BASE_URL: z.string().url().optional(),
  JEV_MODEL: z.string().min(1).optional(),
  GOOGLE_CLIENT_ID: z.string().min(1, "GOOGLE_CLIENT_ID wajib diisi"),
  GOOGLE_CLIENT_SECRET: z.string().min(1, "GOOGLE_CLIENT_SECRET wajib diisi"),
  TOKEN_ENC_KEY: z.string().min(1, "TOKEN_ENC_KEY wajib diisi"),
  YT_KUOTA_HARIAN: z.coerce.number().int().positive().default(10_000),
  INTERVAL_KOMENTAR_MENIT: z.coerce.number().int().min(1).max(60).default(2),
  JEV_KONKURENSI: z.coerce.number().int().min(1).max(16).default(4),
  MAKS_CHANNEL_PER_PUTARAN: z.coerce.number().int().min(1).max(1000).default(50),
});
const EnvLengkapSchema = EnvSchema.transform((e, ctx) => {
  const url = lengkapiDatabaseUrl(e.DATABASE_URL, e.SUPABASE_DB_PASSWORD || undefined);
  const masalah = masalahDatabaseUrl(url);
  if (masalah) {
    ctx.addIssue({ code: "custom", path: ["DATABASE_URL"], message: masalah });
    return z.NEVER;
  }
  return { ...e, DATABASE_URL: url };
});
export type EnvWorker = z.output<typeof EnvLengkapSchema>;

/** Validasi env. Pesan galat hanya menyebut nama variabel, tidak pernah nilainya. */
export function bacaEnv(sumber: NodeJS.ProcessEnv = process.env): EnvWorker {
  const r = EnvLengkapSchema.safeParse(sumber);
  if (!r.success) {
    const daftar = r.error.issues.map((i) => `- ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Konfigurasi worker tidak lengkap:\n${daftar}`);
  }
  return r.data;
}
