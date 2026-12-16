/** Klien YouTube diuji dengan fetch tiruan: tidak ada panggilan ke YouTube sungguhan. */
import { describe, expect, it, vi } from "vitest";
import {
  buatKlienYouTube,
  KuotaTidakCukupError,
  PencatatKuota,
  PenyimpananKuotaMemori,
  pesanGalat,
  YouTubeError,
} from "../src/index.js";

const TOKEN = "ya29.token-akses-rahasia";

function jsonRes(status: number, body: unknown) {
  return new Response(body === undefined ? null : JSON.stringify(body), { status });
}
function galatGoogle(status: number, reason: string) {
  return jsonRes(status, { error: { code: status, message: `pesan ${reason}`, errors: [{ reason, domain: "youtube.api" }] } });
}

function siapkan(respons: Array<Response | (() => Response)>, batasHarian = 10_000) {
  const antre = [...respons];
  const f = vi.fn(async (_u: string | URL | Request, _i?: RequestInit) => {
    const r = antre.shift();
    if (!r) throw new Error("respons tiruan habis");
    return typeof r === "function" ? r() : r;
  });
  const simpan = new PenyimpananKuotaMemori();
  const kuota = new PencatatKuota({ penyimpanan: simpan, batasHarian });
  const aksesToken = vi.fn(async (_paksa: boolean) => TOKEN);
  const tidur = vi.fn(async () => {});
  const yt = buatKlienYouTube({ aksesToken, kuota, channelId: "ch-1", fetch: f as unknown as typeof fetch, tidur });
  return { yt, f, simpan, kuota, aksesToken, tidur };
}

const komentar = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  snippet: {
    videoId: "vid1",
    textDisplay: "tampilan",
    textOriginal: `teks ${id}`,
    authorDisplayName: "Budi",
    authorChannelId: { value: "UCbudi" },
    authorChannelUrl: "http://www.youtube.com/@budi_77",
    authorProfileImageUrl: "https://yt3/avatar.jpg",
    publishedAt: "2026-12-16T10:00:00Z",
    ...extra,
  },
});

describe("klien YouTube", () => {
  it("daftarThread: parameter benar, header Bearer, 1 unit, pemetaan komentar", async () => {
    const { yt, f, simpan } = siapkan([
      jsonRes(200, {
        items: [
          {
            id: "t1",
            snippet: { videoId: "vid1", totalReplyCount: 7, topLevelComment: komentar("t1") },
            replies: { comments: [komentar("t1.r1", { parentId: "t1", textOriginal: undefined })] },
          },
        ],
        nextPageToken: "hal2",
      }),
    ]);
    const r = await yt.daftarThread({ ytChannelId: "UCkreator" });
    const [url, init] = f.mock.calls[0]!;
    const u = new URL(String(url));
    expect(u.origin + u.pathname).toBe("https://youtube.googleapis.com/youtube/v3/commentThreads");
    expect(Object.fromEntries(u.searchParams)).toMatchObject({
      part: "snippet,replies",
      allThreadsRelatedToChannelId: "UCkreator",
      order: "time",
      textFormat: "plainText",
      maxResults: "100",
    });
    expect((init!.headers as Record<string, string>).authorization).toBe(`Bearer ${TOKEN}`);
    expect(r.nextPageToken).toBe("hal2");
    expect(r.thread[0]).toMatchObject({ id: "t1", totalReplyCount: 7, videoId: "vid1" });
    expect(r.thread[0]!.teratas).toMatchObject({ teks: "teks t1", penulisChannelId: "UCbudi", penulisHandle: "@budi_77", parentId: null });
    // textOriginal kosong -> pakai textDisplay (plainText)
    expect(r.thread[0]!.balasan[0]).toMatchObject({ teks: "tampilan", parentId: "t1", videoId: "vid1" });
    expect(simpan.entri).toHaveLength(1);
    expect(simpan.entri[0]).toMatchObject({ method: "commentThreads.list", unit: 1, sukses: true, channelId: "ch-1" });
  });

  it("aturStatusModerasi: POST, 204 tanpa body, 50 unit, banAuthor hanya dengan rejected", async () => {
    const { yt, f, simpan } = siapkan([new Response(null, { status: 204 }), new Response(null, { status: 204 })]);
    await yt.aturStatusModerasi(["a", "b"], "heldForReview");
    const u1 = new URL(String(f.mock.calls[0]![0]));
    expect(f.mock.calls[0]![1]!.method).toBe("POST");
    expect(u1.pathname).toBe("/youtube/v3/comments/setModerationStatus");
    expect(u1.searchParams.get("id")).toBe("a,b");
    expect(u1.searchParams.get("moderationStatus")).toBe("heldForReview");
    expect(u1.searchParams.has("banAuthor")).toBe(false);

    await yt.aturStatusModerasi(["c"], "rejected", { banAuthor: true });
    expect(new URL(String(f.mock.calls[1]![0])).searchParams.get("banAuthor")).toBe("true");
    expect(simpan.entri.map((e) => [e.unit, e.prioritas])).toEqual([
      [50, "komentar_hapus"],
      [50, "komentar_hapus"],
    ]);

    await expect(yt.aturStatusModerasi(["x"], "heldForReview", { banAuthor: true })).rejects.toThrow(/banAuthor/);
    await expect(yt.aturStatusModerasi(Array.from({ length: 51 }, (_, i) => `k${i}`), "heldForReview")).rejects.toThrow(/50/);
  });

  it("daftarThreadVideo: filter videoId, 1 unit, halaman berikutnya", async () => {
    const { yt, f, simpan } = siapkan([
      jsonRes(200, {
        nextPageToken: "hal2",
        items: [{ id: "t1", snippet: { videoId: "abcdefghijk", totalReplyCount: 0, topLevelComment: komentar("t1") } }],
      }),
    ]);
    const r = await yt.daftarThreadVideo({ videoId: "abcdefghijk", pageToken: "hal1" });
    const u = new URL(String(f.mock.calls[0]![0]));
    expect(u.pathname).toBe("/youtube/v3/commentThreads");
    expect(u.searchParams.get("videoId")).toBe("abcdefghijk");
    expect(u.searchParams.get("allThreadsRelatedToChannelId")).toBeNull();
    expect(u.searchParams.get("pageToken")).toBe("hal1");
    expect(u.searchParams.get("maxResults")).toBe("100");
    expect(r.nextPageToken).toBe("hal2");
    expect(r.thread[0]!.teratas.id).toBe("t1");
    expect(simpan.entri.map((e) => [e.method, e.unit])).toEqual([["commentThreads.list", 1]]);
  });

  it("daftarVideo: membawa channel pemilik dan gambar kecil", async () => {
    const { yt } = siapkan([
      jsonRes(200, {
        items: [
          {
            id: "abcdefghijk",
            snippet: {
              title: "Resep",
              channelId: "UCkreator",
              thumbnails: { default: { url: "https://i.ytimg.com/d.jpg" }, medium: { url: "https://i.ytimg.com/m.jpg" } },
            },
          },
        ],
      }),
    ]);
    const [v] = await yt.daftarVideo(["abcdefghijk"]);
    expect(v).toEqual({ id: "abcdefghijk", judul: "Resep", publishedAt: null, channelId: "UCkreator", thumbnailUrl: "https://i.ytimg.com/m.jpg" });
  });

  it("memulihkan (published) memakai prioritas pemulihan", async () => {
    const { yt, simpan } = siapkan([new Response(null, { status: 204 })]);
    await yt.aturStatusModerasi(["a"], "published");
    expect(simpan.entri[0]!.prioritas).toBe("pemulihan");
  });

  it("401 -> token disegarkan sekali lalu diulang", async () => {
    const { yt, aksesToken, simpan } = siapkan([galatGoogle(401, "authError"), jsonRes(200, { items: [] })]);
    const r = await yt.daftarVideo(["v1"]);
    expect(r).toEqual([]);
    expect(aksesToken.mock.calls.map((c) => c[0])).toEqual([false, true]);
    expect(simpan.entri.map((e) => e.sukses)).toEqual([false, true]);
  });

  it("quotaExceeded -> galat kuota_habis dan kuota ditandai habis", async () => {
    const { yt, kuota, f } = siapkan([galatGoogle(403, "quotaExceeded")]);
    const e = await yt.daftarThread({ ytChannelId: "UC" }).catch((x) => x);
    expect(e).toBeInstanceOf(YouTubeError);
    expect(e.kategori).toBe("kuota_habis");
    expect((await kuota.ringkasan()).habis).toBe(true);
    await expect(yt.daftarThread({ ytChannelId: "UC" })).rejects.toBeInstanceOf(KuotaTidakCukupError);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("accessNotConfigured -> api_nonaktif dengan petunjuk mengaktifkan API, tidak diulang", async () => {
    const { yt, f } = siapkan([galatGoogle(403, "accessNotConfigured")]);
    const e = await yt.daftarThread({ ytChannelId: "UC" }).catch((x) => x);
    expect(e).toBeInstanceOf(YouTubeError);
    expect(e.kategori).toBe("api_nonaktif");
    expect(e.bisaDiulang).toBe(false);
    expect(pesanGalat(e)).toMatch(/YouTube Data API v3 belum aktif/);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("galat sementara diulang dengan jeda, lalu menyerah", async () => {
    const { yt, tidur, f } = siapkan([galatGoogle(500, "backendError"), galatGoogle(503, "backendError"), galatGoogle(500, "backendError")]);
    const e = await yt.daftarBalasan({ parentId: "t1" }).catch((x) => x);
    expect(e.kategori).toBe("sementara");
    expect(f).toHaveBeenCalledTimes(3);
    expect(tidur).toHaveBeenCalledTimes(2);
  });

  it("forbidden tidak diulang dan dipetakan ke tanpa_izin", async () => {
    const { yt, f } = siapkan([galatGoogle(403, "forbidden")]);
    const e = await yt.aturStatusModerasi(["a"], "heldForReview").catch((x) => x);
    expect(e.kategori).toBe("tanpa_izin");
    expect(f).toHaveBeenCalledTimes(1);
    expect(String(e.message)).not.toContain(TOKEN);
  });

  it("kuota lokal tidak cukup -> fetch tidak dipanggil", async () => {
    const { yt, f } = siapkan([], 40);
    await expect(yt.aturStatusModerasi(["a"], "heldForReview")).rejects.toBeInstanceOf(KuotaTidakCukupError);
    expect(f).not.toHaveBeenCalled();
  });

  it("channelSaya membaca judul, handle, dan thumbnail", async () => {
    const { yt, simpan } = siapkan([
      jsonRes(200, { items: [{ id: "UCx", snippet: { title: "Kanal X", customUrl: "@kanalx", thumbnails: { default: { url: "https://t/x.jpg" } } } }] }),
    ]);
    expect(await yt.channelSaya()).toEqual({ ytChannelId: "UCx", judul: "Kanal X", handle: "@kanalx", thumbnailUrl: "https://t/x.jpg" });
    expect(simpan.entri[0]).toMatchObject({ method: "channels.list", prioritas: "koneksi" });
  });
});
