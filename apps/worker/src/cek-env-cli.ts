/**
 * `pnpm cek:env` : periksa .env sebelum menjalankan mode sungguhan.
 * `pnpm cek:env --offline` : hanya cek format, tanpa menghubungi server mana pun.
 *
 * Membaca .env dengan cara yang sama seperti worker (folder kerja, lalu root monorepo).
 * Yang dicetak hanya nama variabel dan petunjuk, tidak pernah nilainya.
 */
import { fileURLToPath } from "node:url";
import { config as muatEnv } from "dotenv";
import postgres from "postgres";
import { adaGagal, alamatPenting, cekFormat, cekOnline, formatLaporan, type DepsCekOnline } from "./cek-env.js";

muatEnv({ quiet: true });
muatEnv({ path: fileURLToPath(new URL("../../../.env", import.meta.url)), quiet: true });

const deps: DepsCekOnline = {
  fetch,
  async cekDatabase(url) {
    const sql = postgres(url, { max: 1, connect_timeout: 15, idle_timeout: 1, onnotice: () => {} });
    try {
      const [baris] = await sql<{ ada: boolean }[]>`select to_regclass('public.video_checks') is not null as ada`;
      return { adaSkema: baris?.ada === true };
    } finally {
      await sql.end({ timeout: 2 }).catch(() => {});
    }
  },
};

async function utama() {
  const env = process.env;
  const offline = process.argv.includes("--offline");
  const format = cekFormat(env);
  const bagian = [{ judul: "1. Isi file .env", hasil: format }];
  if (!offline) {
    console.log("Memeriksa koneksi ke Supabase, Google, dan Jev...");
    bagian.push({ judul: "2. Koneksi", hasil: await cekOnline(env, format, deps) });
  }
  console.log(formatLaporan(bagian, alamatPenting(env)));
  process.exitCode = adaGagal(bagian.flatMap((b) => b.hasil)) ? 1 : 0;
}

utama().catch((e: unknown) => {
  // Jangan cetak objek galat utuh: bisa memuat connection string.
  console.error(`Pemeriksaan berhenti: ${(e as Error)?.name ?? "galat"}`);
  process.exitCode = 1;
});
