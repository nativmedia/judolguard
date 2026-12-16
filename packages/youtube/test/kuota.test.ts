import { describe, expect, it } from "vitest";
import {
  BATAS_PRIORITAS,
  BIAYA,
  hariPasifik,
  KuotaTidakCukupError,
  PencatatKuota,
  PenyimpananKuotaMemori,
} from "../src/index.js";

function buat(batasHarian = 100, waktu = new Date("2026-12-16T10:00:00Z")) {
  const simpan = new PenyimpananKuotaMemori();
  let jam = waktu;
  const p = new PencatatKuota({ penyimpanan: simpan, batasHarian, sekarang: () => jam });
  return { p, simpan, setWaktu: (w: Date) => (jam = w) };
}

describe("biaya kuota", () => {
  it("sesuai Quota Calculator resmi", () => {
    expect(BIAYA["commentThreads.list"]).toBe(1);
    expect(BIAYA["comments.list"]).toBe(1);
    expect(BIAYA["comments.setModerationStatus"]).toBe(50);
    expect(BIAYA["liveChatMessages.streamList"]).toBe(5);
    expect(BIAYA["liveChatMessages.delete"]).toBe(20);
    expect(BIAYA["liveChatBans.insert"]).toBe(200);
  });

  it("urutan prioritas: live dan pemulihan di atas komentar", () => {
    expect(BATAS_PRIORITAS.pemulihan).toBe(1);
    expect(BATAS_PRIORITAS.live_hapus).toBeGreaterThanOrEqual(BATAS_PRIORITAS.live_baca);
    expect(BATAS_PRIORITAS.live_baca).toBeGreaterThan(BATAS_PRIORITAS.komentar_hapus);
    expect(BATAS_PRIORITAS.komentar_hapus).toBeGreaterThan(BATAS_PRIORITAS.komentar_baca);
    expect(BATAS_PRIORITAS.komentar_baca).toBeLessThanOrEqual(0.8);
  });
});

describe("hariPasifik", () => {
  it("musim dingin (PST, UTC-8)", () => {
    expect(hariPasifik(new Date("2026-12-16T07:59:59Z"))).toBe("2026-12-15");
    expect(hariPasifik(new Date("2026-12-16T08:00:00Z"))).toBe("2026-12-16");
  });
  it("musim panas (PDT, UTC-7)", () => {
    expect(hariPasifik(new Date("2026-07-01T06:59:59Z"))).toBe("2026-06-30");
    expect(hariPasifik(new Date("2026-07-01T07:00:00Z"))).toBe("2026-07-01");
  });
  it("reset 15.00 WIB di musim dingin", () => {
    // 14.59 WIB = 07.59 UTC (masih hari kemarin PT); 15.00 WIB = 08.00 UTC.
    expect(hariPasifik(new Date("2026-12-16T14:59:00+07:00"))).toBe("2026-12-15");
    expect(hariPasifik(new Date("2026-12-16T15:00:00+07:00"))).toBe("2026-12-16");
  });
});

describe("PencatatKuota", () => {
  it("memesan unit sesuai method dan mencatat hasil", async () => {
    const { p, simpan } = buat();
    const t = await p.pesan("commentThreads.list", "komentar_baca", "ch1");
    await p.selesai(t, true);
    const t2 = await p.pesan("comments.list", "komentar_baca", "ch1", 3);
    await p.selesai(t2, false, "forbidden");
    expect((await p.ringkasan()).terpakai).toBe(4);
    expect(simpan.entri.map((e) => [e.method, e.unit, e.sukses, e.kodeError])).toEqual([
      ["commentThreads.list", 1, true, null],
      ["comments.list", 3, false, "forbidden"],
    ]);
    expect(simpan.entri[0]!.hariPt).toBe("2026-12-16");
  });

  it("polling komentar berhenti di 80%, live dan pemulihan tetap jalan", async () => {
    const { p } = buat(100);
    for (let i = 0; i < 80; i++) await p.pesan("commentThreads.list", "komentar_baca");
    await expect(p.pesan("commentThreads.list", "komentar_baca")).rejects.toBeInstanceOf(KuotaTidakCukupError);
    await expect(p.pesan("liveBroadcasts.list", "deteksi_live")).rejects.toBeInstanceOf(KuotaTidakCukupError);
    await p.pesan("liveChatMessages.streamList", "live_baca"); // 85
    await p.pesan("liveChatMessages.streamList", "live_baca"); // 90
    await p.pesan("liveChatMessages.streamList", "live_baca"); // 95
    await expect(p.pesan("liveChatMessages.streamList", "live_baca")).rejects.toBeInstanceOf(KuotaTidakCukupError);
    await p.pesan("comments.list", "pemulihan"); // 96, pemulihan boleh sampai 100%
    expect((await p.ringkasan()).terpakai).toBe(96);
  });

  it("panggilan mahal ditolak bila melewati batas prioritasnya, tanpa memakai unit", async () => {
    const { p } = buat(100);
    for (let i = 0; i < 60; i++) await p.pesan("commentThreads.list", "komentar_baca");
    await expect(p.pesan("comments.setModerationStatus", "komentar_hapus")).rejects.toThrow(/Kuota tidak cukup/);
    expect((await p.ringkasan()).terpakai).toBe(60);
  });

  it("quotaExceeded dari YouTube menghentikan semua prioritas sampai hari PT berganti", async () => {
    const { p, setWaktu } = buat(100);
    await p.pesan("commentThreads.list", "komentar_baca");
    await p.tandaiHabis();
    await expect(p.pesan("comments.setModerationStatus", "pemulihan")).rejects.toBeInstanceOf(KuotaTidakCukupError);
    const r = await p.ringkasan();
    expect(r.habis).toBe(true);
    setWaktu(new Date("2026-12-17T08:00:00Z")); // hari PT berikutnya
    await expect(p.pesan("commentThreads.list", "komentar_baca")).resolves.toMatchObject({ hariPt: "2026-12-17" });
  });

  it("batas dihitung dari kuota harian yang dikonfigurasi", () => {
    const { p } = buat(10_000);
    expect(p.batasUntuk("komentar_baca")).toBe(8000);
    expect(p.batasUntuk("komentar_hapus")).toBe(9000);
    expect(p.batasUntuk("live_hapus")).toBe(10_000);
  });
});
