/**
 * Tes migrasi + RLS terhadap Postgres sungguhan.
 * Berjalan hanya bila TEST_DATABASE_URL diisi (mis. postgres://postgres@localhost:5432/postgres).
 * Tes membuat database sementara, memasang tiruan Supabase (stub-supabase.sql) dan semua
 * migrasi di supabase/migrations, lalu menghapusnya lagi.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import postgres, { type Sql } from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const URL_UJI = process.env.TEST_DATABASE_URL;
const akar = fileURLToPath(new URL("../../../", import.meta.url));

const U1 = "11111111-1111-1111-1111-111111111111";
const U2 = "22222222-2222-2222-2222-222222222222";

describe.skipIf(!URL_UJI)("migrasi dan RLS", () => {
  let admin: Sql;
  let db: Sql;
  const namaDb = `jg_uji_${Date.now()}`;
  let chA = "";
  let chB = "";
  const d: Record<string, string> = {};

  /** Jalankan fn sebagai pengguna Supabase (role authenticated + klaim sub). */
  async function sebagai<T>(uid: string | null, fn: (sql: Sql) => Promise<T>): Promise<T> {
    return db.begin(async (tx) => {
      await tx.unsafe(`set local role ${uid ? "authenticated" : "anon"}`);
      if (uid) await tx`select set_config('request.jwt.claim.sub', ${uid}, true)`;
      return fn(tx as unknown as Sql);
    }) as Promise<T>;
  }

  beforeAll(async () => {
    admin = postgres(URL_UJI!, { max: 1, onnotice: () => {} });
    await admin.unsafe(`create database ${namaDb}`);
    const u = new URL(URL_UJI!);
    u.pathname = `/${namaDb}`;
    db = postgres(u.toString(), { max: 1, onnotice: () => {} });

    await db.unsafe(readFileSync(join(akar, "packages/db/test/stub-supabase.sql"), "utf8"));
    const dir = join(akar, "supabase/migrations");
    for (const f of readdirSync(dir).filter((x) => x.endsWith(".sql")).sort()) {
      await db.unsafe(readFileSync(join(dir, f), "utf8"));
    }

    await db`insert into auth.users (id, email, raw_user_meta_data) values
      (${U1}, 'a@contoh.id', '{"full_name":"Kreator A"}'),
      (${U2}, 'b@contoh.id', '{"full_name":"Kreator B"}')`;
    const [a] = await db<{ id: string }[]>`insert into channels (owner_id, yt_channel_id, judul) values (${U1}, 'UCa', 'Channel A') returning id`;
    const [b] = await db<{ id: string }[]>`insert into channels (owner_id, yt_channel_id, judul) values (${U2}, 'UCb', 'Channel B') returning id`;
    chA = a!.id;
    chB = b!.id;
    await db`insert into channel_settings (channel_id) values (${chA}), (${chB})`;
    await db`insert into channel_secrets (channel_id, refresh_token_enc) values (${chA}, 'v1:rahasia')`;
    await db`insert into quota_ledger (hari_pt, method, unit, prioritas, sukses) values (current_date, 'commentThreads.list', 1, 'komentar_baca', true)`;
    await db`insert into error_log (sumber, pesan) values ('uji', 'contoh')`;

    const buat = async (kunci: string, ch: string, status: string, statusYt: string | null) => {
      const [m] = await db<{ id: string }[]>`insert into messages (channel_id, sumber, yt_id, teks_asli, teks_normal)
        values (${ch}, 'komentar', ${"yt-" + kunci}, 'teks', 'teks') returning id`;
      const [k] = await db<{ id: string }[]>`insert into decisions (message_id, channel_id, versi_kebijakan, mode, aksi_kebijakan, aksi, status, status_yt)
        values (${m!.id}, ${ch}, 'uji', 'auto', 'hapus', 'hapus', ${status}, ${statusYt}) returning id`;
      d[kunci] = k!.id;
    };
    await buat("a_review", chA, "menunggu_review", null);
    await buat("a_tersembunyi", chA, "dieksekusi", "heldForReview");
    await buat("a_ditolak", chA, "dieksekusi", "rejected");
    await buat("a_biasa", chA, "tercatat", null);
    await buat("b_review", chB, "menunggu_review", null);
  });

  afterAll(async () => {
    await db?.end();
    await admin?.unsafe(`drop database if exists ${namaDb} with (force)`);
    await admin?.end();
  });

  it("trigger membuat profil untuk pengguna baru", async () => {
    const r = await db`select id, nama, role, plan_id from profiles order by nama`;
    expect(r.map((x) => [x.nama, x.role, x.plan_id])).toEqual([
      ["Kreator A", "creator", "gratis"],
      ["Kreator B", "creator", "gratis"],
    ]);
  });

  it("kreator hanya melihat channel, keputusan, dan statistik miliknya", async () => {
    const ch = await sebagai(U1, (s) => s`select judul from channels`);
    expect(ch.map((x) => x.judul)).toEqual(["Channel A"]);
    const kep = await sebagai(U1, (s) => s`select channel_id from decisions`);
    expect(new Set(kep.map((x) => x.channel_id))).toEqual(new Set([chA]));
    const st = await sebagai(U1, (s) => s`select channel_id from statistik_harian`);
    expect(st.every((x) => x.channel_id === chA)).toBe(true);
    const pr = await sebagai(U1, (s) => s`select nama from profiles`);
    expect(pr.map((x) => x.nama)).toEqual(["Kreator A"]);
  });

  it("tabel rahasia dan operasional tertutup bagi pengguna", async () => {
    for (const t of ["channel_secrets", "quota_ledger", "quota_harian", "jev_usage", "error_log", "comment_threads"]) {
      await expect(sebagai(U1, (s) => s.unsafe(`select * from ${t}`))).rejects.toThrow(/permission denied/);
    }
  });

  it("anon tidak bisa membaca apa pun", async () => {
    await expect(sebagai(null, (s) => s`select * from channels`)).rejects.toThrow(/permission denied/);
    await expect(sebagai(null, (s) => s`select ajukan_aksi(${[d.a_review!]}::uuid[], 'setujui')`)).rejects.toThrow(
      /permission denied/,
    );
  });

  it("role dan paket tidak bisa diubah sendiri", async () => {
    await expect(sebagai(U1, (s) => s`update profiles set role = 'admin' where id = ${U1}`)).rejects.toThrow(/permission denied/);
    const r = await sebagai(U1, (s) => s`update profiles set nama = 'Nama Baru' where id = ${U1} returning nama`);
    expect(r[0]?.nama).toBe("Nama Baru");
  });

  it("pengaturan: ubah milik sendiri saja, ambang tervalidasi", async () => {
    const a = await sebagai(U1, (s) => s`update channel_settings set mode = 'auto' where channel_id = ${chA} returning mode`);
    expect(a).toHaveLength(1);
    const b = await sebagai(U1, (s) => s`update channel_settings set mode = 'auto' where channel_id = ${chB} returning mode`);
    expect(b).toHaveLength(0);
    await expect(
      sebagai(U1, (s) => s`update channel_settings set ambang_review = 0.95, ambang_hapus = 0.9 where channel_id = ${chA}`),
    ).rejects.toThrow(/ambang_review_maks_hapus/);
    await expect(
      sebagai(U1, (s) => s`update channels set status = 'active', owner_id = ${U2} where id = ${chA}`),
    ).rejects.toThrow(/permission denied/);
  });

  it("aturan kata hanya bisa ditambah ke channel sendiri", async () => {
    await sebagai(U1, (s) => s`insert into word_rules (channel_id, jenis, pola) values (${chA}, 'blocklist', 'situsjudi')`);
    await expect(
      sebagai(U1, (s) => s`insert into word_rules (channel_id, jenis, pola) values (${chB}, 'blocklist', 'x')`),
    ).rejects.toThrow(/row-level security/);
  });

  it("keputusan tidak bisa diubah langsung, hanya lewat ajukan_aksi", async () => {
    await expect(sebagai(U1, (s) => s`update decisions set status = 'disetujui'`)).rejects.toThrow(/permission denied/);
  });

  it("ajukan_aksi memeriksa pemilik dan transisi status", async () => {
    const n = async (ids: string[], aksi: string, uid = U1) =>
      (await sebagai(uid, (s) => s<{ n: number }[]>`select ajukan_aksi(${ids}::uuid[], ${aksi}) as n`))[0]!.n;

    expect(await n([d.b_review!], "setujui")).toBe(0); // milik orang lain
    expect(await n([d.a_biasa!], "pulihkan")).toBe(0); // belum disembunyikan
    expect(await n([d.a_ditolak!], "pulihkan")).toBe(0); // rejected tidak bisa dipulihkan
    expect(await n([d.a_ditolak!], "ban")).toBe(0); // sudah rejected
    expect(await n([d.a_review!], "setujui")).toBe(1);
    expect(await n([d.a_tersembunyi!], "pulihkan")).toBe(1);
    expect(await n([d.a_biasa!], "hapus_ban")).toBe(1);
    await expect(n([d.a_biasa!], "hapus_semua")).rejects.toThrow(/Aksi tidak dikenal/);

    const r = await db`select id, status, target_yt, ban_penulis, ditinjau_oleh from decisions where channel_id = ${chA}`;
    const per = Object.fromEntries(r.map((x) => [x.id, x]));
    expect(per[d.a_review!]).toMatchObject({ status: "disetujui", target_yt: null, ditinjau_oleh: U1 });
    expect(per[d.a_tersembunyi!]).toMatchObject({ status: "antre", target_yt: "published", ban_penulis: false });
    expect(per[d.a_biasa!]).toMatchObject({ status: "antre", target_yt: "rejected", ban_penulis: true });
    const log = await db`select count(*)::int as n from decision_log where channel_id = ${chA}`;
    expect(log[0]!.n).toBe(3);
    const lain = await db`select status from decisions where id = ${d.b_review!}`;
    expect(lain[0]!.status).toBe("menunggu_review");
  });

  it("menghapus channel ikut menghapus rahasia dan datanya", async () => {
    await db`delete from channels where id = ${chA}`;
    const r = await db`select
      (select count(*) from channel_secrets where channel_id = ${chA})::int as rahasia,
      (select count(*) from decisions where channel_id = ${chA})::int as keputusan`;
    expect(r[0]).toEqual({ rahasia: 0, keputusan: 0 });
  });
});
