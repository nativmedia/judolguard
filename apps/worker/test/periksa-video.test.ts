import { describe, expect, it } from "vitest";
import { periksaVideo } from "../src/periksa-video.js";
import { buatDeps, jevTiruan, RepoMemori, YouTubeTiruan, type KomentarTiruan } from "./bantu.js";

const k = (id: string, teks: string, waktu: string, extra: Partial<KomentarTiruan> = {}): KomentarTiruan => ({ id, teks, waktu, ...extra });

/** Video vid1 milik kreator (berisi komentar lama), vid2 juga milik kreator, vid9 milik channel lain. */
function siapkan() {
  const repo = new RepoMemori();
  repo.tambahChannel("ch1", "UCkreator", "active", { mode: "auto" });
  // Pemindaian rutin sudah pernah berjalan: batas umur komentar berlaku di sana, tidak di sini.
  repo.channel.get("ch1")!.cursorKomentar = "2026-12-16T09:00:00Z";
  const yt = new YouTubeTiruan();
  yt.pemilikVideo.set("vid9", "UClain");
  yt.thread = [
    { teratas: k("a1", "[judol] wd lancar cek bio", "2025-03-01T10:00:00Z"), balasan: [] },
    {
      teratas: k("a2", "Resepnya enak banget", "2025-03-02T10:00:00Z"),
      balasan: Array.from({ length: 7 }, (_, i) =>
        k(`a2.${i}`, i === 6 ? "[judol] daftar sekarang bonus" : `mantap ${i}`, `2025-03-02T11:0${i}:00Z`),
      ),
    },
    { teratas: k("a3", "makasih semua", "2025-03-03T10:00:00Z", { penulisId: "UCkreator" }), balasan: [] },
    { teratas: k("b1", "[judol] video lain", "2026-12-16T10:00:00Z", { videoId: "vid2" }), balasan: [] },
    { teratas: k("x1", "[judol] slot gacor", "2026-12-10T10:00:00Z", { videoId: "vid9" }), balasan: [] },
    { teratas: k("x2", "[ragu] cuan dari situs sebelah", "2026-12-10T11:00:00Z", { videoId: "vid9" }), balasan: [] },
    {
      teratas: k("x3", "videonya keren", "2026-12-10T12:00:00Z", { videoId: "vid9" }),
      balasan: Array.from({ length: 7 }, (_, i) => k(`x3.${i}`, `balasan ${i}`, `2026-12-10T12:1${i}:00Z`, { videoId: "vid9" })),
    },
    { teratas: k("x4", "[judol] dari pemilik video", "2026-12-10T13:00:00Z", { videoId: "vid9", penulisId: "UClain" }), balasan: [] },
  ];
  const jev = jevTiruan();
  const { deps } = buatDeps({ repo, yt, jev });
  return { repo, yt, deps, jev };
}

describe("cek video", () => {
  it("video sendiri: semua komentar (termasuk yang lama) dibaca, dianalisis, dan ditindak sesuai mode", async () => {
    const { repo, yt, deps, jev } = siapkan();
    const id = repo.mintaPeriksa("ch1", "vid1");
    const [p] = await repo.klaimPemeriksaanVideo(1);

    const h = await periksaVideo(deps, p!);

    expect(h).toMatchObject({ status: "selesai", milikSendiri: true, judulVideo: "Judul vid1", terpotong: false, galat: null });
    expect(h.komentarDibaca).toBe(9); // a1, a2 + 7 balasan; komentar kreator (a3) dilewati
    expect(h.komentarBaru).toBe(9);
    expect(h.judol).toBe(2);
    expect(h.antre).toBe(2);
    expect(repo.pemeriksaan.get(id)!.status).toBe("selesai");
    // Hanya komentar video ini; video lain tidak ikut.
    expect(repo.pesan.some((x) => x.ytId === "b1")).toBe(false);
    // Balasan lengkap thread a2 diambil lewat comments.list; thread tidak didaftarkan ke cek ulang.
    expect(yt.panggilan.filter((c) => c.path === "comments" && c.params.parentId === "a2")).toHaveLength(1);
    expect(yt.panggilan.filter((c) => c.path === "commentThreads").every((c) => c.params.videoId === "vid1")).toBe(true);
    expect(repo.thread.size).toBe(0);
    expect(repo.video.get("vid1")).toBe("Judul vid1");
    expect(jev.tanya).toHaveBeenCalledTimes(9);
  });

  it("memeriksa ulang video yang sama tidak menganalisis ulang komentar yang sudah ada", async () => {
    const { repo, deps, jev } = siapkan();
    repo.mintaPeriksa("ch1", "vid1");
    await periksaVideo(deps, (await repo.klaimPemeriksaanVideo(1))[0]!);
    jev.tanya.mockClear();

    repo.mintaPeriksa("ch1", "vid1");
    const h = await periksaVideo(deps, (await repo.klaimPemeriksaanVideo(1))[0]!);

    expect(h.komentarBaru).toBe(0);
    expect(h.judol).toBe(2);
    expect(jev.tanya).not.toHaveBeenCalled();
  });

  it("video channel lain: hanya laporan, tanpa menyimpan komentar dan tanpa moderasi", async () => {
    const { repo, yt, deps } = siapkan();
    const id = repo.mintaPeriksa("ch1", "vid9");
    const h = await periksaVideo(deps, (await repo.klaimPemeriksaanVideo(1))[0]!);

    expect(h).toMatchObject({ status: "selesai", milikSendiri: false, judol: 1, review: 1, antre: 0 });
    // x1, x2, x3 + 5 balasan yang ikut di thread; komentar pemilik video (x4) tidak dinilai.
    expect(h.komentarDibaca).toBe(8);
    // Balasan x3 lebih dari 5 dan tidak diambil -> terpotong.
    expect(h.terpotong).toBe(true);
    expect(yt.panggilan.some((c) => c.path === "comments")).toBe(false);
    expect(repo.pesan).toHaveLength(0);
    expect(repo.keputusan).toHaveLength(0);
    const item = repo.pemeriksaan.get(id)!.item;
    expect(item.map((x) => [x.ytCommentId, x.hasil])).toEqual([
      ["x1", "judol"],
      ["x2", "review"],
    ]);
    expect(repo.jevUsage).toBe(8);
    expect(repo.channel.get("ch1")!.status).toBe("active");
  });

  it("video channel lain: jumlah komentar yang dianalisis dibatasi", async () => {
    const { repo, deps, jev } = siapkan();
    deps.opsi.maksKomentarCekVideoLain = 3;
    repo.mintaPeriksa("ch1", "vid9");
    const h = await periksaVideo(deps, (await repo.klaimPemeriksaanVideo(1))[0]!);

    expect(h.komentarDibaca).toBe(3);
    expect(h.terpotong).toBe(true);
    expect(jev.tanya).toHaveBeenCalledTimes(3);
  });

  it("video tidak ditemukan: gagal dengan pesan jelas, komentar tidak dibaca", async () => {
    const { repo, yt, deps } = siapkan();
    yt.videoTidakAda.add("vidHilang01");
    repo.mintaPeriksa("ch1", "vidHilang01");
    const h = await periksaVideo(deps, (await repo.klaimPemeriksaanVideo(1))[0]!);

    expect(h.status).toBe("gagal");
    expect(h.galat).toMatch(/tidak ditemukan/);
    expect(yt.panggilan.some((c) => c.path === "commentThreads")).toBe(false);
  });

  it("komentar dinonaktifkan: gagal, channel tetap aktif", async () => {
    const { repo, yt, deps } = siapkan();
    yt.galatPaksa.push({ path: "commentThreads", status: 403, reason: "commentsDisabled" });
    repo.mintaPeriksa("ch1", "vid1");
    const h = await periksaVideo(deps, (await repo.klaimPemeriksaanVideo(1))[0]!);

    expect(h).toMatchObject({ status: "gagal", galat: "Komentar dinonaktifkan untuk video ini." });
    expect(repo.channel.get("ch1")!.status).toBe("active");
  });

  it("forbidden di video channel lain tidak mencabut status channel kreator", async () => {
    const { repo, yt, deps } = siapkan();
    yt.galatPaksa.push({ path: "commentThreads", status: 403, reason: "forbidden" });
    repo.mintaPeriksa("ch1", "vid9");
    const h = await periksaVideo(deps, (await repo.klaimPemeriksaanVideo(1))[0]!);

    expect(h.status).toBe("gagal");
    expect(h.galat).toMatch(/tidak mengizinkan/);
    expect(repo.channel.get("ch1")!.status).toBe("active");
  });

  it("channel yang tidak aktif tidak memanggil YouTube", async () => {
    const { repo, yt, deps } = siapkan();
    repo.channel.get("ch1")!.status = "revoked";
    repo.mintaPeriksa("ch1", "vid1");
    const h = await periksaVideo(deps, (await repo.klaimPemeriksaanVideo(1))[0]!);

    expect(h.status).toBe("gagal");
    expect(h.galat).toMatch(/Hubungkan ulang/);
    expect(yt.panggilan).toHaveLength(0);
  });
});
