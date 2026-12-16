import { randomBytes } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { aadChannel, enkripsiToken } from "@judolguard/youtube";
import { analisisDaftar } from "../src/analisis.js";
import { jalankanAntrean } from "../src/eksekutor.js";
import { pindaiKomentar } from "../src/komentar.js";
import { _bersihkanUntukTes } from "../src/log.js";
import { ChannelPerluDihubungkanUlang, PenyediaToken } from "../src/token.js";
import { buatDeps, jevTiruan, RepoMemori, YouTubeTiruan, type KomentarTiruan } from "./bantu.js";

const T0 = Date.parse("2026-12-16T10:00:00Z");
const jam = (menit: number) => new Date(T0 + menit * 60_000).toISOString();
const k = (id: string, teks: string, menit: number, extra: Partial<KomentarTiruan> = {}): KomentarTiruan => ({
  id,
  teks,
  waktu: jam(menit),
  ...extra,
});

function siapkanKanal(pengaturan: Parameters<RepoMemori["tambahChannel"]>[3] = {}) {
  const repo = new RepoMemori();
  repo.tambahChannel("ch1", "UCkreator", "active", pengaturan);
  const yt = new YouTubeTiruan();
  yt.thread = [
    {
      teratas: k("t1", "Videonya bagus banget, makasih ilmunya", 1),
      balasan: [
        k("t1.a", "[judol] situs gacor wd lancar cek profil", 2),
        k("t1.b", "[judol] kreator boleh nulis apa saja", 3, { penulisId: "UCkreator" }),
        k("t1.c", "setuju bang", 4),
      ],
    },
    { teratas: k("t2", "[judol] link di bio pasti maxwin", 5), balasan: [] },
    {
      teratas: k("t3", "Ada yang dari Bandung?", 6),
      balasan: Array.from({ length: 7 }, (_, i) => k(`t3.${i}`, i === 6 ? "[judol] daftar sekarang bonus 100%" : `saya dari kota ${i}`, 7 + i)),
    },
  ];
  return { repo, yt };
}

describe("pindai komentar", () => {
  it("pemindaian pertama: simpan komentar + semua balasan, lewati komentar kreator, analisis, antrekan", async () => {
    const { repo, yt } = siapkanKanal();
    const { deps, simpanKuota } = buatDeps({ repo, yt });

    const h = await pindaiKomentar(deps, "ch1");

    expect(h.tuntas).toBe(true);
    expect(h.pesanBaru).toBe(12); // t1 + 2 balasan (bukan kreator) + t2 + t3 + 7 balasan
    expect(repo.pesan.some((p) => p.ytId === "t1.b")).toBe(false);
    // t3 punya 7 balasan (>5) -> comments.list parentId=t3
    expect(yt.panggilan.filter((p) => p.path === "comments" && p.params.parentId === "t3")).toHaveLength(1);
    expect(yt.panggilan.filter((p) => p.path === "videos")).toHaveLength(1);

    const antre = repo.keputusan.filter((x) => x.status === "antre");
    expect(antre).toHaveLength(3);
    expect(antre.every((x) => x.targetYt === "heldForReview" && !x.banPenulis)).toBe(true);
    expect(repo.keputusan.filter((x) => x.status === "tercatat")).toHaveLength(9);
    expect(repo.channel.get("ch1")!.cursorKomentar).toBe(jam(6));
    // Kuota: commentThreads (2 halaman) + comments.list + videos.list, masing-masing 1 unit.
    expect(simpanKuota.entri.map((e) => e.method).sort()).toEqual(
      ["commentThreads.list", "commentThreads.list", "comments.list", "videos.list"].sort(),
    );
  });

  it("pemindaian berikutnya berhenti di watermark dan tidak membuat duplikat", async () => {
    const { repo, yt } = siapkanKanal();
    const { deps } = buatDeps({ repo, yt });
    await pindaiKomentar(deps, "ch1");
    const jumlahPesan = repo.pesan.length;

    yt.thread.push({ teratas: k("t4", "[judol] deposit pulsa tanpa potongan", 60), balasan: [] });
    yt.panggilan = [];
    yt.halaman = 1;
    deps.opsi.tumpangTindihMenit = 0;
    const h = await pindaiKomentar(deps, "ch1");

    expect(h.pesanBaru).toBe(1);
    expect(repo.pesan.length).toBe(jumlahPesan + 1);
    // Ada 4 halaman (t4, t3, t2, t1); berhenti di halaman ke-3 karena t2 sudah di bawah watermark.
    expect(yt.panggilan.filter((p) => p.path === "commentThreads")).toHaveLength(3);
    expect(new Set(repo.keputusan.map((x) => x.messageId)).size).toBe(repo.keputusan.length);
    expect(repo.channel.get("ch1")!.cursorKomentar).toBe(jam(60));
  });

  it("balasan baru di thread lama terdeteksi lewat cek ulang berkala", async () => {
    const { repo, yt } = siapkanKanal();
    let kini = new Date(T0 + 20 * 60_000);
    const { deps } = buatDeps({ repo, yt, sekarang: () => kini });
    deps.opsi.tumpangTindihMenit = 0;
    await pindaiKomentar(deps, "ch1");

    // Spam masuk sebagai balasan di t1 (thread lama, tidak naik ke urutan teratas).
    yt.thread[0]!.balasan.push(k("t1.d", "[judol] main di sini pasti jp", 30));
    kini = new Date(kini.getTime() + 11 * 60_000);
    yt.panggilan = [];
    const h = await pindaiKomentar(deps, "ch1");

    expect(yt.panggilan.some((p) => p.path === "commentThreads" && p.params.id?.includes("t1"))).toBe(true);
    expect(h.pesanBaru).toBe(1);
    const baru = repo.pesan.find((p) => p.ytId === "t1.d")!;
    expect(repo.keputusan.find((x) => x.messageId === baru.id)!.status).toBe("antre");
  });

  it("komentar lama yang sudah dibersihkan (>30 hari) tidak dianalisis ulang", async () => {
    const { repo, yt } = siapkanKanal();
    let kini = new Date(T0 + 20 * 60_000);
    const { deps } = buatDeps({ repo, yt, sekarang: () => kini });
    deps.opsi.tumpangTindihMenit = 0;
    await pindaiKomentar(deps, "ch1");

    // 40 hari kemudian: pembersihan sudah menghapus semua pesan, tapi thread t1 masih ramai.
    kini = new Date(T0 + 40 * 86_400_000);
    repo.pesan = [];
    repo.thread.get("t1")!.aktif = kini.getTime();
    yt.thread[0]!.balasan.push(k("t1.d", "[judol] main di sini pasti jp", 40 * 24 * 60 - 5));
    yt.panggilan = [];
    const h = await pindaiKomentar(deps, "ch1");

    // Hanya balasan baru; t1.a, t1.c, dan t3 (terbit 40 hari lalu) tidak disimpan ulang.
    expect(h.pesanBaru).toBe(1);
    expect(repo.pesan.map((p) => p.ytId)).toEqual(["t1.d"]);
  });

  it("mode dry_run hanya mencatat; mode review masuk antrean review", async () => {
    const a = siapkanKanal({ mode: "dry_run" });
    await pindaiKomentar(buatDeps({ repo: a.repo, yt: a.yt }).deps, "ch1");
    expect(a.repo.keputusan.filter((x) => x.status === "antre")).toHaveLength(0);
    const dry = a.repo.keputusan.filter((x) => x.aksiKebijakan === "hapus");
    expect(dry).toHaveLength(3);
    expect(dry.every((x) => x.status === "tercatat" && !x.eksekusi && x.alasan.includes("mode_dry_run"))).toBe(true);

    const b = siapkanKanal({ mode: "review" });
    await pindaiKomentar(buatDeps({ repo: b.repo, yt: b.yt }).deps, "ch1");
    expect(b.repo.keputusan.filter((x) => x.status === "menunggu_review")).toHaveLength(3);
  });

  it("izin ditolak (forbidden) menandai channel no_permission tanpa memajukan watermark", async () => {
    const { repo, yt } = siapkanKanal();
    yt.galatPaksa.push({ path: "commentThreads", status: 403, reason: "forbidden" });
    const h = await pindaiKomentar(buatDeps({ repo, yt }).deps, "ch1");
    expect(h.tuntas).toBe(false);
    expect(h.galat).toBe("channel");
    expect(repo.channel.get("ch1")!.status).toBe("no_permission");
    expect(repo.channel.get("ch1")!.cursorKomentar).toBeNull();
  });

  it("channel yang tidak aktif tidak dipindai", async () => {
    const repo = new RepoMemori();
    repo.tambahChannel("ch1", "UCk", "revoked");
    const yt = new YouTubeTiruan();
    await pindaiKomentar(buatDeps({ repo, yt }).deps, "ch1");
    expect(yt.fetch).not.toHaveBeenCalled();
  });
});

describe("analisis", () => {
  it("Jev gagal: pesan tetap tersimpan tanpa keputusan, galat dicatat sekali, lalu dianalisis ulang", async () => {
    const { repo, yt } = siapkanKanal();
    const { deps } = buatDeps({ repo, yt, jev: jevTiruan({ gagal: true }) });
    await pindaiKomentar(deps, "ch1");
    expect(repo.pesan.length).toBe(12);
    expect(repo.keputusan).toHaveLength(0);
    expect(repo.galat.filter((g) => g.sumber === "analisis")).toHaveLength(1);

    deps.jev = jevTiruan();
    const h = await analisisDaftar(deps, await repo.pesanTertunda());
    expect(h.keputusan).toBe(12);
    expect(h.antre).toBe(3);
  });

  it("blocklist kreator memutus hapus tanpa memanggil Jev", async () => {
    const repo = new RepoMemori();
    repo.tambahChannel("ch1", "UCk");
    repo.aturanKata.push({
      id: "r1",
      channel_id: "ch1",
      jenis: "blocklist",
      cocok: "mengandung",
      target: "teks",
      pola: "zeus88",
      bobot: "kuat",
      label: null,
      created_at: "",
    });
    const yt = new YouTubeTiruan();
    yt.thread = [{ teratas: k("x1", "mampir ke Z E U S 8 8 ya", 1), balasan: [] }];
    const jev = jevTiruan();
    await pindaiKomentar(buatDeps({ repo, yt, jev }).deps, "ch1");
    expect(jev.tanya).not.toHaveBeenCalled();
    expect(repo.keputusan[0]).toMatchObject({ aksi: "hapus", status: "antre", alasan: ["blocklist_kreator"] });
  });

  it("auto-ban: pelanggaran ke-N dari penulis yang sama menjadi hapus_ban (rejected + banAuthor)", async () => {
    const repo = new RepoMemori();
    repo.tambahChannel("ch1", "UCk", "active", { auto_ban: true, auto_ban_setelah: 2 });
    const yt = new YouTubeTiruan();
    yt.thread = [
      { teratas: k("s1", "[judol] gacor parah", 1, { penulisId: "UCspam", penulis: "Spammer" }), balasan: [] },
      { teratas: k("s2", "[judol] wd lancar", 2, { penulisId: "UCspam", penulis: "Spammer" }), balasan: [] },
    ];
    await pindaiKomentar(buatDeps({ repo, yt }).deps, "ch1");
    const urut = [...repo.keputusan].sort((a, b) => a.aksi.localeCompare(b.aksi));
    expect(urut.map((x) => [x.aksi, x.targetYt, x.banPenulis])).toEqual([
      ["hapus", "heldForReview", false],
      ["hapus_ban", "rejected", true],
    ]);
    expect(repo.strike.get("ch1:UCspam")!.jumlah).toBe(2);
  });
});

describe("eksekusi antrean", () => {
  async function siapkanAntre(jumlah: number, batasKuota = 10_000) {
    const repo = new RepoMemori();
    repo.tambahChannel("ch1", "UCk");
    const yt = new YouTubeTiruan();
    yt.halaman = 100;
    yt.thread = Array.from({ length: jumlah }, (_, i) => ({ teratas: k(`j${i}`, `[judol] promo ${i}`, i), balasan: [] }));
    const b = buatDeps({ repo, yt, batasKuota });
    b.deps.opsi.maksHalamanAwal = 5;
    await pindaiKomentar(b.deps, "ch1");
    yt.panggilan = [];
    return b;
  }

  it("dikirim per 50 ID (50 unit per panggilan) lalu ditandai dieksekusi", async () => {
    const { deps, repo, yt, simpanKuota } = await siapkanAntre(120);
    expect(repo.keputusan.filter((x) => x.status === "antre")).toHaveLength(120);
    const h = await jalankanAntrean(deps);
    expect(h).toMatchObject({ berhasil: 120, gagal: 0, panggilan: 3 });
    expect(yt.moderasi.map((m) => m.ids.length)).toEqual([50, 50, 20]);
    expect(yt.moderasi.every((m) => m.status === "heldForReview" && !m.ban)).toBe(true);
    expect(repo.keputusan.every((x) => x.status === "dieksekusi" && x.statusYt === "heldForReview")).toBe(true);
    expect(simpanKuota.entri.filter((e) => e.method === "comments.setModerationStatus").map((e) => e.unit)).toEqual([50, 50, 50]);
  });

  it("pemulihan dikerjakan lebih dulu; ban memakai rejected + banAuthor", async () => {
    const { deps, repo, yt } = await siapkanAntre(3);
    await jalankanAntrean(deps);
    const [a, b] = repo.keputusan;
    repo.ajukan(b!.id, "rejected", true);
    repo.ajukan(a!.id, "published");
    yt.moderasi = [];
    await jalankanAntrean(deps);
    expect(yt.moderasi.map((m) => [m.status, m.ban])).toEqual([
      ["published", false],
      ["rejected", true],
    ]);
    expect(repo.keputusan.find((x) => x.id === a!.id)!.status).toBe("dipulihkan");
    expect(repo.keputusan.find((x) => x.id === b!.id)!.statusYt).toBe("rejected");
    expect(repo.strike.get(`ch1:${b!.authorChannelId}`)!.banned).toBe(true);
  });

  it("komentar yang sudah hilang dipisahkan, sisanya tetap diproses", async () => {
    const { deps, repo, yt } = await siapkanAntre(4);
    yt.hilang.add("j2");
    const h = await jalankanAntrean(deps);
    expect(h.berhasil).toBe(3);
    expect(h.gagal).toBe(1);
    const gagal = repo.keputusan.find((x) => x.status === "gagal")!;
    expect(repo.pesan.find((p) => p.id === gagal.messageId)!.ytId).toBe("j2");
    expect(gagal.error).toMatch(/sudah tidak ada/);
  });

  it("kuota tidak cukup: sisa antrean ditunda, bukan digagalkan", async () => {
    // batas 200 -> komentar_hapus boleh sampai 180 unit. Pemindaian awal memakai ~4 unit.
    const { deps, repo } = await siapkanAntre(160, 200);
    const h = await jalankanAntrean(deps);
    expect(h.berhasil).toBe(150);
    expect(h.ditunda).toBe(10);
    const sisa = repo.keputusan.filter((x) => x.status === "antre");
    expect(sisa).toHaveLength(10);
    expect(sisa.every((x) => x.cobaLagiAt !== null && x.error === "Menunggu kuota YouTube")).toBe(true);
  });

  it("galat sementara: dicoba lagi nanti sampai batas percobaan", async () => {
    const { deps, repo, yt } = await siapkanAntre(2);
    for (let i = 0; i < 3; i++) yt.galatPaksa.push({ path: "comments/setModerationStatus", status: 503, reason: "backendError" });
    const h = await jalankanAntrean(deps);
    expect(h.ditunda).toBe(2);
    expect(repo.keputusan.every((x) => x.status === "antre" && x.percobaan === 1 && x.cobaLagiAt)).toBe(true);
  });
});

describe("token dan log", () => {
  it("invalid_grant menandai channel revoked", async () => {
    const repo = new RepoMemori();
    repo.tambahChannel("ch1", "UCk");
    const kunci = randomBytes(32);
    repo.rahasia.set("ch1", enkripsiToken("1//refresh", kunci, aadChannel("ch1")));
    const f = vi.fn(async () => new Response(JSON.stringify({ error: "invalid_grant" }), { status: 400 }));
    const p = new PenyediaToken(repo, { clientId: "c", clientSecret: "s" }, kunci, f as unknown as typeof fetch);
    await expect(p.untuk("ch1")).rejects.toBeInstanceOf(ChannelPerluDihubungkanUlang);
    expect(repo.channel.get("ch1")!.status).toBe("revoked");
  });

  it("access token disimpan sementara dan disegarkan bila dipaksa", async () => {
    const repo = new RepoMemori();
    repo.tambahChannel("ch1", "UCk");
    const kunci = randomBytes(32);
    repo.rahasia.set("ch1", enkripsiToken("1//refresh", kunci, aadChannel("ch1")));
    let n = 0;
    const f = vi.fn(async () => new Response(JSON.stringify({ access_token: `ya29.t${++n}`, expires_in: 3600, token_type: "Bearer" }), { status: 200 }));
    const p = new PenyediaToken(repo, { clientId: "c", clientSecret: "s" }, kunci, f as unknown as typeof fetch);
    expect(await p.untuk("ch1")).toBe("ya29.t1");
    expect(await p.untuk("ch1")).toBe("ya29.t1");
    expect(await p.untuk("ch1", true)).toBe("ya29.t2");
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("log menyamarkan token dan kunci rahasia", () => {
    const x = _bersihkanUntukTes({
      refresh_token: "1//abc",
      pesan: "gagal dengan Bearer ya29.rahasia dan 1//refreshrahasia",
      nested: { OPENCODE_API_KEY: "sk-123456789" },
    }) as Record<string, unknown>;
    expect(JSON.stringify(x)).not.toMatch(/ya29\.rahasia|1\/\/refreshrahasia|sk-123456789|1\/\/abc/);
  });
});
