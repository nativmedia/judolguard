/**
 * Alat bantu tes worker: repo di memori, YouTube tiruan, dan Jev tiruan.
 * Tidak ada panggilan jaringan sungguhan.
 */
import { randomUUID } from "node:crypto";
import { vi } from "vitest";
import type { KlienJev, ResponsJev } from "@judolguard/core";
import type { BarisAturanKata, BarisPengaturan, StatusChannel, StatusYouTube } from "@judolguard/db";
import {
  buatKlienYouTube,
  PencatatKuota,
  PenyimpananKuotaMemori,
  type KlienYouTube,
} from "@judolguard/youtube";
import { OPSI_BAWAAN, type DepsWorker } from "../src/deps.js";
import { logSenyap } from "../src/log.js";
import type {
  ChannelPindai,
  HasilPemeriksaan,
  ItemLaporan,
  KeputusanAntre,
  KeputusanBaru,
  KonteksChannel,
  PemeriksaanVideo,
  PesanAnalisis,
  PesanBaru,
  Repo,
  ThreadDisimpan,
} from "../src/repo.js";

export const PENGATURAN_UJI: BarisPengaturan = {
  channel_id: "ch1",
  aktif: true,
  mode: "auto",
  ambang_hapus: 0.9,
  ambang_review: 0.6,
  ambang_membahas: 0.3,
  review_spam_lain: false,
  pantau_komentar: true,
  pantau_live: true,
  auto_ban: false,
  auto_ban_setelah: 3,
  pakai_aturan_bawaan: true,
  updated_at: new Date().toISOString(),
};

interface KeputusanMemori extends KeputusanBaru {
  id: string;
  statusYt: StatusYouTube | null;
  percobaan: number;
  error: string | null;
  cobaLagiAt: Date | null;
}

export class RepoMemori implements Repo {
  channel = new Map<string, ChannelPindai & { lastPoll: Date | null }>();
  rahasia = new Map<string, string>();
  pengaturan = new Map<string, BarisPengaturan>();
  aturanKata: BarisAturanKata[] = [];
  aturanPenulis: { channelId: string; jenis: "allow" | "block"; id: string }[] = [];
  video = new Map<string, string>();
  thread = new Map<string, ThreadDisimpan & { channelId: string; aktif: number }>();
  pesan: (PesanBaru & { id: string; dibuat: number })[] = [];
  keputusan: KeputusanMemori[] = [];
  strike = new Map<string, { jumlah: number; banned: boolean }>();
  galat: { channelId: string | null; sumber: string; kode: string | null; pesan: string }[] = [];
  jevUsage = 0;
  pemeriksaan = new Map<string, PemeriksaanVideo & { status: string; hasil: HasilPemeriksaan | null; item: ItemLaporan[] }>();

  tambahChannel(id: string, ytChannelId: string, status: StatusChannel = "active", pengaturan: Partial<BarisPengaturan> = {}) {
    this.channel.set(id, { id, ytChannelId, judul: `Channel ${id}`, status, cursorKomentar: null, lastThreadRecheckAt: null, lastPoll: null });
    this.pengaturan.set(id, { ...PENGATURAN_UJI, channel_id: id, ...pengaturan });
    this.rahasia.set(id, "rahasia");
  }

  async channelJatuhTempo() {
    return [...this.channel.values()].filter((c) => c.status === "active").map((c) => c.id);
  }
  async ambilChannel(id: string) {
    const c = this.channel.get(id);
    return c ? { ...c } : null;
  }
  async ambilRahasia(id: string) {
    return this.rahasia.get(id) ?? null;
  }
  async setStatusChannel(id: string, status: StatusChannel) {
    const c = this.channel.get(id);
    if (c) c.status = status;
  }
  async catatPollKomentar(id: string, o: { cursor: string | null; recheckAt: Date | null }) {
    const c = this.channel.get(id)!;
    c.lastPoll = new Date();
    if (o.cursor) c.cursorKomentar = o.cursor;
    if (o.recheckAt) c.lastThreadRecheckAt = o.recheckAt.toISOString();
  }
  async ambilKonteks(channelId: string): Promise<KonteksChannel | null> {
    const p = this.pengaturan.get(channelId);
    if (!p) return null;
    const pen = this.aturanPenulis.filter((a) => a.channelId === channelId);
    return {
      pengaturan: p,
      aturanKata: this.aturanKata.filter((a) => a.channel_id === channelId),
      penulisAllow: pen.filter((a) => a.jenis === "allow").map((a) => a.id),
      penulisBlock: pen.filter((a) => a.jenis === "block").map((a) => a.id),
    };
  }
  async judulVideo(ids: string[]) {
    return new Map(ids.filter((i) => this.video.has(i)).map((i) => [i, this.video.get(i)!]));
  }
  async simpanVideo(_c: string, v: { id: string; judul: string }[]) {
    for (const x of v) this.video.set(x.id, x.judul);
  }
  async simpanThread(channelId: string, t: ThreadDisimpan[]) {
    for (const x of t) {
      const lama = this.thread.get(x.id);
      this.thread.set(x.id, {
        ...x,
        channelId,
        balasanTerperiksa: Math.max(lama?.balasanTerperiksa ?? 0, x.balasanTerperiksa),
        aktif: !lama || x.totalReplyCount > lama.totalReplyCount ? Date.now() : lama.aktif,
      });
    }
  }
  async threadUntukDicek(channelId: string, sejak: Date, batas: number) {
    return [...this.thread.values()]
      .filter((t) => t.channelId === channelId && t.aktif >= sejak.getTime())
      .sort((a, b) => b.aktif - a.aktif)
      .slice(0, batas)
      .map((t) => ({ id: t.id, totalReplyCount: t.totalReplyCount, balasanTerperiksa: t.balasanTerperiksa }));
  }
  async simpanPesan(p: PesanBaru[]) {
    const baru: string[] = [];
    for (const x of p) {
      if (this.pesan.some((y) => y.sumber === x.sumber && y.ytId === x.ytId)) continue;
      const id = randomUUID();
      this.pesan.push({ ...x, id, dibuat: Date.now() });
      baru.push(id);
    }
    return baru;
  }
  private keAnalisis(p: PesanBaru & { id: string }): PesanAnalisis {
    return {
      id: p.id,
      channelId: p.channelId,
      sumber: p.sumber,
      ytVideoId: p.ytVideoId,
      authorChannelId: p.authorChannelId,
      authorNama: p.authorNama,
      authorHandle: p.authorHandle,
      teksAsli: p.teksAsli,
      judulVideo: p.ytVideoId ? (this.video.get(p.ytVideoId) ?? null) : null,
    };
  }
  async pesanUntukAnalisis(ids: string[]) {
    return this.pesan.filter((p) => ids.includes(p.id) && !this.keputusan.some((k) => k.messageId === p.id)).map((p) => this.keAnalisis(p));
  }
  async pesanTertunda() {
    return this.pesan.filter((p) => !this.keputusan.some((k) => k.messageId === p.id)).map((p) => this.keAnalisis(p));
  }
  async jumlahPelanggaran(channelId: string, author: string) {
    return this.strike.get(`${channelId}:${author}`)?.jumlah ?? 0;
  }
  async simpanKeputusan(k: KeputusanBaru) {
    const ada = this.keputusan.find((x) => x.messageId === k.messageId);
    if (ada) return ada.id;
    const id = randomUUID();
    this.keputusan.push({ ...k, id, statusYt: null, percobaan: 0, error: null, cobaLagiAt: null });
    if (k.hitungPelanggaran && k.authorChannelId) {
      const kunci = `${k.channelId}:${k.authorChannelId}`;
      const s = this.strike.get(kunci) ?? { jumlah: 0, banned: false };
      this.strike.set(kunci, { ...s, jumlah: s.jumlah + 1 });
    }
    if (k.usage) this.jevUsage++;
    return id;
  }
  async ambilAntre(batas: number): Promise<KeputusanAntre[]> {
    const kini = Date.now();
    return this.keputusan
      .filter((k) => k.status === "antre" && k.targetYt && (!k.cobaLagiAt || k.cobaLagiAt.getTime() <= kini))
      .filter((k) => this.channel.get(k.channelId)?.status === "active")
      .slice(0, batas)
      .map((k) => ({
        id: k.id,
        channelId: k.channelId,
        ytCommentId: this.pesan.find((p) => p.id === k.messageId)!.ytId,
        authorChannelId: k.authorChannelId,
        targetYt: k.targetYt!,
        banPenulis: k.banPenulis,
        percobaan: k.percobaan,
      }));
  }
  async tandaiDieksekusi(ids: string[], statusYt: StatusYouTube, ban: boolean) {
    for (const k of this.keputusan.filter((x) => ids.includes(x.id) && x.status === "antre")) {
      k.status = statusYt === "published" ? "dipulihkan" : "dieksekusi";
      k.statusYt = statusYt;
      k.error = null;
      if (ban && k.authorChannelId) {
        const kunci = `${k.channelId}:${k.authorChannelId}`;
        this.strike.set(kunci, { jumlah: this.strike.get(kunci)?.jumlah ?? 0, banned: true });
      }
    }
  }
  async tandaiGagal(ids: string[], error: string, cobaLagiAt: Date | null) {
    for (const k of this.keputusan.filter((x) => ids.includes(x.id) && x.status === "antre")) {
      k.status = cobaLagiAt ? "antre" : "gagal";
      k.error = error;
      k.percobaan++;
      k.cobaLagiAt = cobaLagiAt;
    }
  }
  async tundaAntre(ids: string[], cobaLagiAt: Date, error: string | null) {
    for (const k of this.keputusan.filter((x) => ids.includes(x.id) && x.status === "antre")) {
      k.cobaLagiAt = cobaLagiAt;
      k.error = error;
    }
  }
  async bersihkanDataLama() {
    return {};
  }
  /** Bantu tes: seperti minta_periksa_video(). */
  mintaPeriksa(channelId: string, ytVideoId: string) {
    const id = randomUUID();
    this.pemeriksaan.set(id, { id, channelId, ytVideoId, status: "antre", hasil: null, item: [] });
    return id;
  }
  async klaimPemeriksaanVideo(batas: number) {
    const r = [...this.pemeriksaan.values()].filter((p) => p.status === "antre").slice(0, batas);
    for (const p of r) p.status = "berjalan";
    return r.map((p) => ({ id: p.id, channelId: p.channelId, ytVideoId: p.ytVideoId }));
  }
  async selesaikanPemeriksaanVideo(id: string, h: HasilPemeriksaan, item: ItemLaporan[]) {
    const p = this.pemeriksaan.get(id)!;
    p.status = h.status;
    p.hasil = { ...h };
    p.item = [...item];
  }
  async ringkasanVideo(channelId: string, ytVideoId: string) {
    const ids = new Set(this.pesan.filter((x) => x.channelId === channelId && x.ytVideoId === ytVideoId).map((x) => x.id));
    const k = this.keputusan.filter((x) => ids.has(x.messageId));
    return {
      judol: k.filter((x) => x.aksiKebijakan === "hapus" || x.aksiKebijakan === "hapus_ban").length,
      review: k.filter((x) => x.status === "menunggu_review").length,
    };
  }
  async catatPemakaianJev() {
    this.jevUsage++;
  }
  async catatError(channelId: string | null, sumber: string, kode: string | null, pesan: string) {
    this.galat.push({ channelId, sumber, kode, pesan });
  }

  /** Bantu tes: antrekan keputusan seperti ajukan_aksi(). */
  ajukan(id: string, target: StatusYouTube, ban = false) {
    const k = this.keputusan.find((x) => x.id === id)!;
    k.status = "antre";
    k.targetYt = target;
    k.banPenulis = ban;
  }
}

// ---------------- Jev tiruan ----------------
/** Skor promosi ditentukan oleh kata kunci di teks agar tes mudah dibaca. */
export function jevTiruan(opsi: { gagal?: boolean } = {}): KlienJev & { tanya: ReturnType<typeof vi.fn> } {
  const tanya = vi.fn(async (state: Record<string, unknown>): Promise<ResponsJev> => {
    if (opsi.gagal) throw Object.assign(new Error("Jev tidak tersedia"), { name: "JevError" });
    const pesan = (state.pesan as { teks_asli: string }).teks_asli.toLowerCase();
    const promosi = pesan.includes("[judol]") ? 0.97 : pesan.includes("[ragu]") ? 0.7 : 0.03;
    const membahas = pesan.includes("[bahas]") ? 0.8 : 0.05;
    return {
      model: "jev-1.14",
      answers: {
        promosi_judol: { type: "noul", noul: promosi },
        membahas_judol: { type: "noul", noul: membahas },
        kategori: {
          type: "choice",
          choice: promosi > 0.5 ? "judol" : "normal",
          probabilities: { judol: promosi, spam_lain: 0.01, normal: 1 - promosi },
          confidence: 0.9,
        },
        nama_akun_promosi: { type: "noul", noul: 0.02 },
      },
      usage: { input_tokens: 120, output_tokens: 4 },
    };
  });
  return { model: "jev-1.14", tanya };
}

// ---------------- YouTube tiruan ----------------
export interface KomentarTiruan {
  id: string;
  teks: string;
  penulis?: string;
  penulisId?: string;
  waktu: string;
  videoId?: string;
  parentId?: string;
}

export interface ThreadTiruan {
  teratas: KomentarTiruan;
  balasan: KomentarTiruan[];
}

/** Server YouTube palsu berbasis fetch: menjawab commentThreads/comments/videos/setModerationStatus. */
export class YouTubeTiruan {
  thread: ThreadTiruan[] = [];
  panggilan: { path: string; params: Record<string, string>; method: string }[] = [];
  moderasi: { ids: string[]; status: string; ban: boolean }[] = [];
  /** ID komentar yang sudah dihapus pemiliknya: setModerationStatus yang memuatnya gagal 404. */
  hilang = new Set<string>();
  /** Galat paksa untuk path tertentu, sekali pakai per entri. */
  galatPaksa: { path: string; status: number; reason: string }[] = [];
  halaman = 2;
  /** Pemilik video (snippet.channelId) untuk videos.list; bawaan UCkreator. */
  pemilikVideo = new Map<string, string>();
  /** Video yang tidak ditemukan (videos.list mengembalikan daftar kosong). */
  videoTidakAda = new Set<string>();

  private snippet(k: KomentarTiruan) {
    return {
      videoId: k.videoId ?? "vid1",
      textOriginal: k.teks,
      textDisplay: k.teks,
      parentId: k.parentId,
      authorDisplayName: k.penulis ?? "Penonton",
      authorChannelId: { value: k.penulisId ?? `UC-${k.id}` },
      authorChannelUrl: `http://www.youtube.com/@${(k.penulis ?? "penonton").replace(/\s/g, "")}`,
      publishedAt: k.waktu,
    };
  }

  private keThread(t: ThreadTiruan) {
    return {
      id: t.teratas.id,
      snippet: {
        videoId: t.teratas.videoId ?? "vid1",
        totalReplyCount: t.balasan.length,
        topLevelComment: { id: t.teratas.id, snippet: this.snippet(t.teratas) },
      },
      replies: { comments: t.balasan.slice(0, 5).map((b) => ({ id: b.id, snippet: this.snippet({ ...b, parentId: t.teratas.id }) })) },
    };
  }

  fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const u = new URL(String(input));
    const path = u.pathname.replace("/youtube/v3/", "");
    const params = Object.fromEntries(u.searchParams);
    this.panggilan.push({ path, params, method: init?.method ?? "GET" });
    const paksa = this.galatPaksa.findIndex((g) => g.path === path);
    if (paksa >= 0) {
      const g = this.galatPaksa.splice(paksa, 1)[0]!;
      return new Response(JSON.stringify({ error: { code: g.status, message: g.reason, errors: [{ reason: g.reason }] } }), { status: g.status });
    }
    const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });

    if (path === "commentThreads" && params.id) {
      const ids = params.id.split(",");
      return json({ items: this.thread.filter((t) => ids.includes(t.teratas.id)).map((t) => this.keThread(t)) });
    }
    if (path === "commentThreads") {
      const sumber = params.videoId ? this.thread.filter((t) => (t.teratas.videoId ?? "vid1") === params.videoId) : this.thread;
      const urut = [...sumber].sort((a, b) => Date.parse(b.teratas.waktu) - Date.parse(a.teratas.waktu));
      const mulai = params.pageToken ? Number(params.pageToken) : 0;
      const isi = urut.slice(mulai, mulai + this.halaman);
      const lanjut = mulai + this.halaman < urut.length ? String(mulai + this.halaman) : undefined;
      return json({ items: isi.map((t) => this.keThread(t)), nextPageToken: lanjut });
    }
    if (path === "comments") {
      const t = this.thread.find((x) => x.teratas.id === params.parentId);
      return json({ items: (t?.balasan ?? []).map((b) => ({ id: b.id, snippet: this.snippet({ ...b, parentId: params.parentId }) })) });
    }
    if (path === "videos") {
      return json({
        items: params
          .id!.split(",")
          .filter((id) => !this.videoTidakAda.has(id))
          .map((id) => ({
            id,
            snippet: {
              title: `Judul ${id}`,
              channelId: this.pemilikVideo.get(id) ?? "UCkreator",
              thumbnails: { medium: { url: `https://i.ytimg.com/vi/${id}/mqdefault.jpg` } },
            },
          })),
      });
    }
    if (path === "comments/setModerationStatus") {
      const ids = params.id!.split(",");
      if (ids.some((i) => this.hilang.has(i))) {
        return new Response(JSON.stringify({ error: { code: 404, message: "not found", errors: [{ reason: "commentNotFound" }] } }), { status: 404 });
      }
      this.moderasi.push({ ids, status: params.moderationStatus!, ban: params.banAuthor === "true" });
      return new Response(null, { status: 204 });
    }
    return new Response("{}", { status: 404 });
  });
}

export function buatDeps(o: { repo?: RepoMemori; yt?: YouTubeTiruan; jev?: KlienJev; batasKuota?: number; sekarang?: () => Date } = {}) {
  const repo = o.repo ?? new RepoMemori();
  const yt = o.yt ?? new YouTubeTiruan();
  const jev = o.jev ?? jevTiruan();
  const simpanKuota = new PenyimpananKuotaMemori();
  const kuota = new PencatatKuota({ penyimpanan: simpanKuota, batasHarian: o.batasKuota ?? 10_000 });
  const klien = new Map<string, KlienYouTube>();
  const deps: DepsWorker = {
    repo,
    jev,
    log: logSenyap,
    sekarang: o.sekarang ?? (() => new Date()),
    opsi: { ...OPSI_BAWAAN },
    youtube: (channelId) => {
      if (!klien.has(channelId)) {
        klien.set(
          channelId,
          buatKlienYouTube({
            channelId,
            kuota,
            aksesToken: async () => "token-uji",
            fetch: yt.fetch as unknown as typeof fetch,
            tidur: async () => {},
          }),
        );
      }
      return klien.get(channelId)!;
    },
  };
  return { deps, repo, yt, jev, kuota, simpanKuota };
}
