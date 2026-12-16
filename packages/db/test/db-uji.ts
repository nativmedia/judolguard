/**
 * Membuat database Postgres sementara berisi tiruan Supabase + semua migrasi, untuk tes
 * integrasi. Dipakai bila TEST_DATABASE_URL diisi.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import postgres, { type Sql } from "postgres";

export const URL_UJI = process.env.TEST_DATABASE_URL;
const akar = fileURLToPath(new URL("../../../", import.meta.url));

export async function buatDbUji(awalan = "jg_uji"): Promise<{ sql: Sql; url: string; tutup: () => Promise<void> }> {
  if (!URL_UJI) throw new Error("TEST_DATABASE_URL belum diisi");
  const admin = postgres(URL_UJI, { max: 1, onnotice: () => {} });
  const nama = `${awalan}_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
  await admin.unsafe(`create database ${nama}`);
  const u = new URL(URL_UJI);
  u.pathname = `/${nama}`;
  const sql = postgres(u.toString(), { max: 5, onnotice: () => {} });
  await sql.unsafe(readFileSync(join(akar, "packages/db/test/stub-supabase.sql"), "utf8"));
  const dir = join(akar, "supabase/migrations");
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".sql")).sort()) {
    await sql.unsafe(readFileSync(join(dir, f), "utf8"));
  }
  return {
    sql,
    url: u.toString(),
    tutup: async () => {
      await sql.end({ timeout: 5 });
      await admin.unsafe(`drop database if exists ${nama} with (force)`);
      await admin.end();
    },
  };
}
