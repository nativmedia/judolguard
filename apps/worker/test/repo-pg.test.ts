/**
 * Integrasi worker + Postgres sungguhan (YouTube dan Jev tetap tiruan).
 * Berjalan hanya bila TEST_DATABASE_URL diisi.
 */
import type { Sql } from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buatKlienYouTube, PencatatKuota, type KlienYouTube } from "@judolguard/youtube";
import { buatDbUji, URL_UJI } from "../../../packages/db/test/db-uji.js";
import { OPSI_BAWAAN, type DepsWorker } from "../src/deps.js";
import { jalankanAntrean } from "../src/eksekutor.js";
import { pindaiKomentar } from "../src/komentar.js";
import { logSenyap } from "../src/log.js";
import { buatPenyimpananKuotaPg, buatRepoPg } from "../src/repo-pg.js";
import { jevTiruan, YouTubeTiruan } from "./bantu.js";

const U1 = "11111111-1111-1111-1111-111111111111";

describe.skipIf(!URL_UJI)("worker + Postgres", () => {
  let db: Awaited<ReturnType<typeof buatDbUji>>;
  let sql: Sql;
  let ch = "";
  const yt = new YouTubeTiruan();
  let deps: DepsWorker;
  let kuota: PencatatKuota;

  beforeAll(async () => {
    db = await buatDbUji("jg_worker");
    sql = db.sql;
    await sql`insert into auth.users (id, email) values (${U1}, 'a@contoh.id')`;
    const [c] = await sql<{ id: string }[]>`
      insert into channels (owner_id, yt_channel_id, judul, onboarding_selesai) values (${U1}, 'UCkreator', 'Kanal Uji', true) returning id`;
    ch = c!.id;
    await sql`insert into channel_settings (channel_id, mode, auto_ban, auto_ban_setelah) values (${ch}, 'auto', true, 2)`;
    await sql`insert into word_rules (channel_id, jenis, pola) values (${ch}, 'blocklist', 'zeus88')`;
    await sql`insert into author_rules (channel_id, jenis, yt_author_channel_id) values (${ch}, 'allow', 'UCmod')`;

    yt.thread = [
      { teratas: { id: "a1", teks: "[judol] gacor wd lancar", waktu: "2026-12-16T10:01:00Z", penulisId: "UCspam" }, balasan: [] },
      { teratas: { id: "a2", teks: "[judol] maxwin hari ini", waktu: "2026-12-16T10:02:00Z", penulisId: "UCspam" }, balasan: [] },
      {
        teratas: { id: "a3", teks: "Tutorialnya jelas, terima kasih", waktu: "2026-12-16T10:03:00Z" },
        balasan: [
          { id: "a3.1", teks: "mampir ke zeus88 ya", waktu: "2026-12-16T10:04:00Z" },
          { id: "a3.2", teks: "[judol] moderator boleh promo", waktu: "2026-12-16T10:05:00Z", penulisId: "UCmod" },
          { id: "a3.3", teks: "balasan kreator", waktu: "2026-12-16T10:06:00Z", penulisId: "UCkreator" },
        ],
      },
    ];

    const repo = buatRepoPg(sql);
    kuota = new PencatatKuota({ penyimpanan: buatPenyimpananKuotaPg(sql), batasHarian: 10_000 });
    const klien = new Map<string, KlienYouTube>();
    deps = {
      repo,
      jev: jevTiruan(),
      log: logSenyap,
      sekarang: () => new Date(),
      opsi: { ...OPSI_BAWAAN },
      youtube: (id) => {
        if (!klien.has(id)) {
          klien.set(id, buatKlienYouTube({ channelId: id, kuota, aksesToken: async () => "t", fetch: yt.fetch as unknown as typeof fetch }));
        }
        return klien.get(id)!;
      },
    };
  });

  afterAll(async () => {
    await db?.tutup();
  });

  it("channel jatuh tempo hanya yang aktif dan selesai onboarding", async () => {
    expect(await deps.repo.channelJatuhTempo(2, 10)).toEqual([ch]);
  });

  it("pindai -> simpan pesan, thread, video, keputusan, strike, pemakaian Jev dan kuota", async () => {
    const h = await pindaiKomentar(deps, ch);
    expect(h).toMatchObject({ tuntas: true, pesanBaru: 5 });

    const kep = await sql<{ yt_id: string; aksi: string; status: string; target_yt: string | null; ban_penulis: boolean; alasan: string[] }[]>`
      select m.yt_id, d.aksi, d.status, d.target_yt, d.ban_penulis, d.alasan
      from decisions d join messages m on m.id = d.message_id order by m.yt_id`;
    const per = Object.fromEntries(kep.map((x) => [x.yt_id, x]));
    expect(per.a1).toMatchObject({ aksi: "hapus", status: "antre", target_yt: "heldForReview", ban_penulis: false });
    expect(per.a2).toMatchObject({ aksi: "hapus_ban", status: "antre", target_yt: "rejected", ban_penulis: true });
    expect(per["a3.1"]).toMatchObject({ aksi: "hapus", alasan: ["blocklist_kreator"] });
    expect(per["a3.2"]).toMatchObject({ aksi: "biarkan", status: "tercatat", alasan: ["allowlist_penulis"] });
    expect(per.a3).toMatchObject({ aksi: "biarkan", status: "tercatat" });
    expect(per["a3.3"]).toBeUndefined();

    const [s] = await sql`select jumlah from author_strikes where channel_id = ${ch} and author_channel_id = 'UCspam'`;
    expect(s!.jumlah).toBe(2);
    const [j] = await sql`select count(*)::int as n from jev_usage where channel_id = ${ch}`;
    expect(j!.n).toBe(3); // a1, a2, a3 (a3.1 blocklist & a3.2 allowlist tanpa Jev)
    const [v] = await sql`select judul from videos where yt_video_id = 'vid1'`;
    expect(v!.judul).toBe("Judul vid1");
    const [t] = await sql`select total_reply_count, balasan_terperiksa from comment_threads where yt_thread_id = 'a3'`;
    expect(t).toEqual({ total_reply_count: 3, balasan_terperiksa: 3 });
    const [c] = await sql`select comment_cursor_published_at, last_comment_poll_at from channels where id = ${ch}`;
    expect((c!.comment_cursor_published_at as Date).toISOString()).toBe("2026-12-16T10:03:00.000Z");
    expect(c!.last_comment_poll_at).not.toBeNull();
    const r = await kuota.ringkasan();
    expect(r.terpakai).toBeGreaterThanOrEqual(2);
    const [l] = await sql`select count(*)::int as n from quota_ledger where channel_id = ${ch}`;
    expect(l!.n).toBe(r.terpakai);
  });

  it("eksekusi -> status YouTube diperbarui, log dicatat, penulis yang di-ban ditandai", async () => {
    const h = await jalankanAntrean(deps);
    expect(h.berhasil).toBe(3);
    expect(yt.moderasi.map((m) => [m.status, m.ban, m.ids.sort().join(",")])).toEqual([
      ["rejected", true, "a2"],
      ["heldForReview", false, "a1,a3.1"],
    ]);
    const kep = await sql`select status, status_yt from decisions where status_yt is not null order by status_yt`;
    expect(kep.map((x) => [x.status, x.status_yt])).toEqual([
      ["dieksekusi", "heldForReview"],
      ["dieksekusi", "heldForReview"],
      ["dieksekusi", "rejected"],
    ]);
    const [b] = await sql`select banned_at from author_strikes where author_channel_id = 'UCspam'`;
    expect(b!.banned_at).not.toBeNull();
    const [lg] = await sql`select count(*)::int as n from decision_log where jenis like 'dieksekusi_%'`;
    expect(lg!.n).toBe(3);
  });

  it("pulihkan dari web (ajukan_aksi) -> dikerjakan worker -> dipulihkan", async () => {
    const [d] = await sql<{ id: string }[]>`
      select d.id from decisions d join messages m on m.id = d.message_id where m.yt_id = 'a1'`;
    await sql.begin(async (tx) => {
      await tx`set local role authenticated`;
      await tx`select set_config('request.jwt.claim.sub', ${U1}, true)`;
      const [r] = await tx`select ajukan_aksi(${[d!.id]}::uuid[], 'pulihkan') as n`;
      expect(r!.n).toBe(1);
    });
    yt.moderasi = [];
    await jalankanAntrean(deps);
    expect(yt.moderasi).toEqual([{ ids: ["a1"], status: "published", ban: false }]);
    const [x] = await sql`select status, status_yt, ditinjau_oleh from decisions where id = ${d!.id}`;
    expect(x).toEqual({ status: "dipulihkan", status_yt: "published", ditinjau_oleh: U1 });
  });

  it("gagal sementara, tunda, dan catat galat bekerja di SQL", async () => {
    const [d] = await sql<{ id: string }[]>`
      select d.id from decisions d join messages m on m.id = d.message_id where m.yt_id = 'a3'`;
    await sql`update decisions set status = 'antre', target_yt = 'heldForReview' where id = ${d!.id}`;
    await deps.repo.tandaiGagal([d!.id], "sementara", new Date(Date.now() + 60_000));
    let [x] = await sql`select status, percobaan, coba_lagi_at from decisions where id = ${d!.id}`;
    expect(x!.status).toBe("antre");
    expect(x!.percobaan).toBe(1);
    expect(await deps.repo.ambilAntre(10)).toHaveLength(0); // belum waktunya
    await deps.repo.tundaAntre([d!.id], new Date(Date.now() - 1000), "Menunggu kuota YouTube");
    expect(await deps.repo.ambilAntre(10)).toHaveLength(1);
    await deps.repo.tandaiGagal([d!.id], "final", null);
    [x] = await sql`select status, error from decisions where id = ${d!.id}`;
    expect(x).toEqual({ status: "gagal", error: "final" });
    await deps.repo.catatError(ch, "uji", "kode", "pesan", { a: 1 });
    const [e] = await sql`select konteks from error_log where sumber = 'uji'`;
    expect(e!.konteks).toEqual({ a: 1 });
  });

  it("penyimpanan kuota Postgres: batas prioritas dan tanda habis", async () => {
    const simpan = buatPenyimpananKuotaPg(sql);
    expect(await simpan.pesan("2030-01-01", 80, 100, 80)).toBe(true);
    expect(await simpan.pesan("2030-01-01", 1, 100, 80)).toBe(false);
    expect(await simpan.pesan("2030-01-01", 20, 100, 100)).toBe(true);
    await simpan.tandaiHabis("2030-01-01", 100);
    expect(await simpan.pesan("2030-01-01", 1, 100, 100)).toBe(false);
    expect(await simpan.ringkasan("2030-01-01", 100)).toMatchObject({ terpakai: 100, habis: true });
  });

  it("status channel berubah dan pesan tertunda ditemukan", async () => {
    await sql`insert into messages (channel_id, sumber, yt_id, teks_asli, teks_normal, created_at)
      values (${ch}, 'komentar', 'tunda1', 'halo', 'halo', now() - interval '10 minutes')`;
    const p = await deps.repo.pesanTertunda(120, 10);
    expect(p.map((x) => x.teksAsli)).toEqual(["halo"]);
    await deps.repo.setStatusChannel(ch, "revoked", "Izin dicabut");
    const [c] = await sql`select status, status_pesan, status_berubah_at from channels where id = ${ch}`;
    expect(c!.status).toBe("revoked");
    expect(c!.status_berubah_at).not.toBeNull();
    expect(await deps.repo.channelJatuhTempo(2, 10)).toEqual([]);
  });

  it("pembersihan data lama: komentar > 30 hari dan channel yang dicabut > 7 hari", async () => {
    // Channel kedua yang masih aktif, dengan satu pesan lama dan satu pesan baru.
    const [c2] = await sql<{ id: string }[]>`
      insert into channels (owner_id, yt_channel_id, judul) values (${U1}, 'UCaktif', 'Kanal Aktif') returning id`;
    const id2 = c2!.id;
    await sql`insert into messages (channel_id, sumber, yt_id, teks_asli, teks_normal, created_at) values
      (${id2}, 'komentar', 'lama1', 'lama', 'lama', now() - interval '31 days'),
      (${id2}, 'komentar', 'baru1', 'baru', 'baru', now() - interval '1 day')`;
    await sql`insert into videos (yt_video_id, channel_id, judul, updated_at) values
      ('vLama', ${id2}, 'Video lama', now() - interval '40 days'), ('vBaru', ${id2}, 'Video baru', now())`;
    await sql`insert into author_strikes (channel_id, author_channel_id, jumlah, terakhir_at) values
      (${id2}, 'UClama', 1, now() - interval '31 days')`;
    // Channel uji (ch) sudah "revoked" dari tes sebelumnya; mundurkan waktunya 8 hari.
    await sql`update channels set status_berubah_at = now() - interval '8 days' where id = ${ch}`;

    const hasil = await deps.repo.bersihkanDataLama();
    expect(hasil).toMatchObject({ channel_dicabut: 1, video: 1, pelanggaran: 1 });
    expect(hasil.pesan).toBeGreaterThanOrEqual(1);
    expect(await sql`select 1 from channels where id = ${ch}`).toHaveLength(0);
    const sisa = await sql<{ yt_id: string }[]>`select yt_id from messages where channel_id = ${id2} order by yt_id`;
    expect(sisa.map((r) => r.yt_id)).toEqual(["baru1"]);
    expect((await sql`select yt_video_id from videos where channel_id = ${id2}`).map((r) => r.yt_video_id)).toEqual(["vBaru"]);
  });

  it("fungsi kuota dan pembersihan tidak bisa dipanggil pengguna biasa", async () => {
    const sebagaiPengguna = async (q: string) => {
      try {
        await sql.begin(async (tx) => {
          await tx`set local role authenticated`;
          await tx.unsafe(q);
        });
        return "berhasil";
      } catch (e) {
        return (e as Error).message;
      }
    };
    expect(await sebagaiPengguna("select public.pesan_kuota('2030-01-02'::date, 1, 100, 100)")).toMatch(/permission denied/);
    expect(await sebagaiPengguna("select public.tandai_kuota_habis('2030-01-02'::date, 100)")).toMatch(/permission denied/);
    expect(await sebagaiPengguna("select public.bersihkan_data_kedaluwarsa()")).toMatch(/permission denied/);
  });
});
