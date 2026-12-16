import "server-only";
import { z } from "zod";

/**
 * Konfigurasi server. Divalidasi saat dipakai (bukan saat build) supaya mode demo
 * bisa jalan tanpa .env. Pesan galat hanya menyebut NAMA variabel, tidak pernah nilainya.
 */
function validasi<T extends z.ZodTypeAny>(skema: T, judul: string): z.output<T> {
  const r = skema.safeParse(process.env);
  if (!r.success) {
    const daftar = r.error.issues.map((i) => `${i.path.join(".")}`).join(", ");
    throw new Error(`${judul} belum lengkap. Periksa variabel: ${daftar}`);
  }
  return r.data;
}

const SupabaseEnv = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
});

const AdminEnv = SupabaseEnv.extend({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
});

const OAuthEnv = z.object({
  GOOGLE_CLIENT_ID: z.string().min(1),
  GOOGLE_CLIENT_SECRET: z.string().min(1),
  TOKEN_ENC_KEY: z.string().min(1),
  APP_URL: z
    .string()
    .url()
    .transform((u) => u.replace(/\/+$/, "")),
  YT_KUOTA_HARIAN: z.coerce.number().int().positive().default(10_000),
});

export function envSupabase() {
  return validasi(SupabaseEnv, "Konfigurasi Supabase");
}
export function envAdmin() {
  return validasi(AdminEnv, "Konfigurasi Supabase (service role)");
}
const AppEnv = z.object({
  APP_URL: z
    .string()
    .url()
    .transform((u) => u.replace(/\/+$/, "")),
});

export function envApp() {
  return validasi(AppEnv, "Konfigurasi aplikasi");
}
export function envOAuth() {
  return validasi(OAuthEnv, "Konfigurasi Google OAuth");
}

/**
 * Mode demo: data contoh tanpa Supabase/Google, untuk melihat tampilan.
 * Aktif bila JUDOLGUARD_DEMO=1, atau saat development tanpa NEXT_PUBLIC_SUPABASE_URL.
 * Di production tanpa konfigurasi, aplikasi menampilkan galat, bukan diam-diam masuk demo.
 */
export function modeDemo(): boolean {
  if (process.env.JUDOLGUARD_DEMO === "1") return true;
  return process.env.NODE_ENV !== "production" && !process.env.NEXT_PUBLIC_SUPABASE_URL;
}
