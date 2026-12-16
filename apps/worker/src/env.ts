import { z } from "zod";

const EnvSchema = z.object({
  /** Koneksi Postgres LANGSUNG (session mode, port 5432), bukan pooler transaction mode: LISTEN dan pg-boss membutuhkannya. */
  DATABASE_URL: z.string().min(1, "DATABASE_URL wajib diisi"),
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
export type EnvWorker = z.infer<typeof EnvSchema>;

/** Validasi env. Pesan galat hanya menyebut nama variabel, tidak pernah nilainya. */
export function bacaEnv(sumber: NodeJS.ProcessEnv = process.env): EnvWorker {
  const r = EnvSchema.safeParse(sumber);
  if (!r.success) {
    const daftar = r.error.issues.map((i) => `- ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Konfigurasi worker tidak lengkap:\n${daftar}`);
  }
  return r.data;
}
