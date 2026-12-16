/**
 * Klien YouTube Data API v3 untuk moderasi komentar.
 * Hanya dipakai di server/worker. Setiap panggilan memesan kuota dulu lewat PencatatKuota.
 *
 * Referensi (dicek 16 Des 2026):
 * - commentThreads.list  https://developers.google.com/youtube/v3/docs/commentThreads/list
 * - comments.list        https://developers.google.com/youtube/v3/docs/comments/list
 * - comments.setModerationStatus https://developers.google.com/youtube/v3/docs/comments/setModerationStatus
 * - channels.list, videos.list
 */
import { z } from "zod";
import { bacaGalat, YouTubeError } from "./galat";
import type { MethodYouTube, PencatatKuota, Prioritas, TiketKuota } from "./kuota";

export const URL_API_BAWAAN = "https://youtube.googleapis.com/youtube/v3";

// ---------- skema respons (hanya field yang dipakai) ----------
const KomentarSchema = z.object({
  id: z.string(),
  snippet: z.object({
    channelId: z.string().optional(),
    videoId: z.string().optional(),
    textDisplay: z.string().optional(),
    textOriginal: z.string().optional(),
    parentId: z.string().optional(),
    authorDisplayName: z.string().optional(),
    authorProfileImageUrl: z.string().optional(),
    authorChannelUrl: z.string().optional(),
    authorChannelId: z.object({ value: z.string() }).optional(),
    moderationStatus: z.string().optional(),
    publishedAt: z.string().optional(),
    updatedAt: z.string().optional(),
  }),
});

const ThreadSchema = z.object({
  id: z.string(),
  snippet: z.object({
    channelId: z.string().optional(),
    videoId: z.string().optional(),
    topLevelComment: KomentarSchema,
    totalReplyCount: z.number().int().default(0),
  }),
  replies: z.object({ comments: z.array(KomentarSchema).default([]) }).optional(),
});

const DaftarThreadSchema = z.object({ items: z.array(ThreadSchema).default([]), nextPageToken: z.string().optional() });
const DaftarKomentarSchema = z.object({ items: z.array(KomentarSchema).default([]), nextPageToken: z.string().optional() });
const DaftarChannelSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string(),
        snippet: z.object({
          title: z.string(),
          customUrl: z.string().optional(),
          thumbnails: z.record(z.object({ url: z.string() })).optional(),
        }),
      }),
    )
    .default([]),
});
const DaftarVideoSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string(),
        snippet: z.object({
          title: z.string(),
          publishedAt: z.string().optional(),
          channelId: z.string().optional(),
          thumbnails: z.record(z.object({ url: z.string() })).optional(),
        }),
      }),
    )
    .default([]),
});
const KosongSchema = z.unknown();

// ---------- tipe hasil yang dipakai worker ----------
export interface KomentarYT {
  id: string;
  parentId: string | null;
  videoId: string | null;
  teks: string;
  penulisNama: string;
  penulisChannelId: string | null;
  penulisHandle: string | null;
  penulisAvatar: string | null;
  publishedAt: string | null;
  /** heldForReview/likelySpam bila ada; undefined = published. */
  moderationStatus: string | null;
}

export interface ThreadYT {
  id: string;
  videoId: string | null;
  totalReplyCount: number;
  teratas: KomentarYT;
  /** Maksimal 5 balasan; ambil sisanya dengan daftarBalasan(). */
  balasan: KomentarYT[];
}

export interface ChannelYT {
  ytChannelId: string;
  judul: string;
  handle: string | null;
  thumbnailUrl: string | null;
}

export interface VideoYT {
  id: string;
  judul: string;
  publishedAt: string | null;
  /** Channel pemilik video (snippet.channelId). */
  channelId: string | null;
  thumbnailUrl: string | null;
}

export type StatusModerasi = "published" | "heldForReview" | "rejected";

function handleDariUrl(url: string | undefined): string | null {
  if (!url) return null;
  const m = /\/(@[^/?#]+)/.exec(url);
  return m ? decodeURIComponent(m[1]!) : null;
}

function keKomentar(k: z.infer<typeof KomentarSchema>, videoId?: string): KomentarYT {
  const s = k.snippet;
  return {
    id: k.id,
    parentId: s.parentId ?? null,
    videoId: s.videoId ?? videoId ?? null,
    teks: s.textOriginal ?? s.textDisplay ?? "",
    penulisNama: s.authorDisplayName ?? "",
    penulisChannelId: s.authorChannelId?.value ?? null,
    penulisHandle: handleDariUrl(s.authorChannelUrl),
    penulisAvatar: s.authorProfileImageUrl ?? null,
    publishedAt: s.publishedAt ?? null,
    moderationStatus: s.moderationStatus ?? null,
  };
}

// ---------- klien ----------
export interface OpsiKlienYouTube {
  /** Ambil access token. paksaBaru=true setelah 401 untuk menyegarkan token. */
  aksesToken: (paksaBaru: boolean) => Promise<string>;
  kuota?: PencatatKuota;
  /** ID channel internal (uuid) untuk buku kuota. */
  channelId?: string | null;
  fetch?: typeof fetch;
  basisUrl?: string;
  tidur?: (ms: number) => Promise<void>;
  /** Percobaan ulang untuk galat sementara. Default 2. Tiap percobaan memakai kuota lagi. */
  maksUlang?: number;
  timeoutMs?: number;
}

const tidurBawaan = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export interface KlienYouTube {
  channelSaya(): Promise<ChannelYT | null>;
  daftarThread(o: { ytChannelId: string; pageToken?: string; maxResults?: number }): Promise<{ thread: ThreadYT[]; nextPageToken: string | null }>;
  /** commentThreads.list?videoId= : semua thread di satu video, terbaru dulu (1 unit/halaman). */
  daftarThreadVideo(o: { videoId: string; pageToken?: string; maxResults?: number }): Promise<{ thread: ThreadYT[]; nextPageToken: string | null }>;
  threadMenurutId(ids: string[]): Promise<ThreadYT[]>;
  daftarBalasan(o: { parentId: string; pageToken?: string }): Promise<{ komentar: KomentarYT[]; nextPageToken: string | null }>;
  daftarVideo(ids: string[]): Promise<VideoYT[]>;
  aturStatusModerasi(ids: string[], status: StatusModerasi, o?: { banAuthor?: boolean; prioritas?: Prioritas }): Promise<void>;
}

export function buatKlienYouTube(opsi: OpsiKlienYouTube): KlienYouTube {
  const f = opsi.fetch ?? fetch;
  const basis = opsi.basisUrl ?? URL_API_BAWAAN;
  const tidur = opsi.tidur ?? tidurBawaan;
  const maksUlang = opsi.maksUlang ?? 2;
  const timeoutMs = opsi.timeoutMs ?? 20_000;
  const channelId = opsi.channelId ?? null;

  async function panggil<S extends z.ZodTypeAny>(
    method: MethodYouTube,
    prioritas: Prioritas,
    http: "GET" | "POST",
    path: string,
    params: Record<string, string | undefined>,
    skema: S,
  ): Promise<z.output<S>> {
    const url = new URL(`${basis}/${path}`);
    for (const [k, v] of Object.entries(params)) if (v !== undefined) url.searchParams.set(k, v);

    let paksaToken = false;
    for (let percobaan = 0; ; percobaan++) {
      // Token diambil sebelum memesan kuota: bila gagal (mis. izin dicabut), tidak ada unit terpakai
      // dan galatnya diteruskan apa adanya ke pemanggil.
      const token = await opsi.aksesToken(paksaToken);
      const tiket: TiketKuota | null = opsi.kuota ? await opsi.kuota.pesan(method, prioritas, channelId) : null;
      let galat: YouTubeError;
      try {
        const res = await f(url, {
          method: http,
          headers: { authorization: `Bearer ${token}`, accept: "application/json" },
          signal: AbortSignal.timeout(timeoutMs),
        });
        const teks = await res.text();
        let json: unknown = null;
        if (teks) {
          try {
            json = JSON.parse(teks);
          } catch {
            json = null;
          }
        }
        if (res.ok) {
          const hasil = skema.safeParse(json ?? {});
          if (!hasil.success) {
            if (tiket) await opsi.kuota!.selesai(tiket, false, "respons_tidak_valid");
            throw new YouTubeError(`${method}: respons tidak sesuai format`, res.status, null, "lain", method);
          }
          if (tiket) await opsi.kuota!.selesai(tiket, true);
          return hasil.data as z.output<S>;
        }
        galat = bacaGalat(method, res.status, json);
      } catch (e) {
        if (e instanceof YouTubeError) throw e;
        // Kesalahan jaringan atau timeout.
        galat = new YouTubeError(`${method}: ${(e as Error)?.name ?? "galat jaringan"}`, null, null, "sementara", method);
      }

      if (tiket) await opsi.kuota!.selesai(tiket, false, galat.alasan ?? galat.kategori);
      if (galat.kategori === "kuota_habis") {
        await opsi.kuota?.tandaiHabis();
        throw galat;
      }
      if (galat.kategori === "token" && !paksaToken) {
        paksaToken = true;
        continue;
      }
      if (galat.bisaDiulang && percobaan < maksUlang) {
        await tidur(Math.min(30_000, 1000 * 2 ** percobaan));
        continue;
      }
      throw galat;
    }
  }

  return {
    async channelSaya() {
      const r = await panggil("channels.list", "koneksi", "GET", "channels", { part: "snippet", mine: "true" }, DaftarChannelSchema);
      const c = r.items[0];
      if (!c) return null;
      const th = c.snippet.thumbnails;
      return {
        ytChannelId: c.id,
        judul: c.snippet.title,
        handle: c.snippet.customUrl ?? null,
        thumbnailUrl: th?.default?.url ?? th?.medium?.url ?? null,
      };
    },

    async daftarThread({ ytChannelId, pageToken, maxResults = 100 }) {
      const r = await panggil(
        "commentThreads.list",
        "komentar_baca",
        "GET",
        "commentThreads",
        {
          part: "snippet,replies",
          allThreadsRelatedToChannelId: ytChannelId,
          order: "time",
          textFormat: "plainText",
          maxResults: String(Math.min(100, Math.max(1, maxResults))),
          pageToken,
        },
        DaftarThreadSchema,
      );
      return { thread: r.items.map(keThread), nextPageToken: r.nextPageToken ?? null };
    },

    async daftarThreadVideo({ videoId, pageToken, maxResults = 100 }) {
      const r = await panggil(
        "commentThreads.list",
        "komentar_baca",
        "GET",
        "commentThreads",
        {
          part: "snippet,replies",
          videoId,
          order: "time",
          textFormat: "plainText",
          maxResults: String(Math.min(100, Math.max(1, maxResults))),
          pageToken,
        },
        DaftarThreadSchema,
      );
      return { thread: r.items.map(keThread), nextPageToken: r.nextPageToken ?? null };
    },

    async threadMenurutId(ids) {
      if (ids.length === 0) return [];
      if (ids.length > 50) throw new Error("commentThreads.list: maksimal 50 ID per panggilan");
      const r = await panggil(
        "commentThreads.list",
        "komentar_baca",
        "GET",
        "commentThreads",
        { part: "snippet,replies", id: ids.join(","), textFormat: "plainText" },
        DaftarThreadSchema,
      );
      return r.items.map(keThread);
    },

    async daftarBalasan({ parentId, pageToken }) {
      const r = await panggil(
        "comments.list",
        "komentar_baca",
        "GET",
        "comments",
        { part: "snippet", parentId, maxResults: "100", textFormat: "plainText", pageToken },
        DaftarKomentarSchema,
      );
      return { komentar: r.items.map((k) => keKomentar(k)), nextPageToken: r.nextPageToken ?? null };
    },

    async daftarVideo(ids) {
      if (ids.length === 0) return [];
      if (ids.length > 50) throw new Error("videos.list: maksimal 50 ID per panggilan");
      const r = await panggil("videos.list", "komentar_baca", "GET", "videos", { part: "snippet", id: ids.join(",") }, DaftarVideoSchema);
      return r.items.map((v) => {
        const th = v.snippet.thumbnails;
        return {
          id: v.id,
          judul: v.snippet.title,
          publishedAt: v.snippet.publishedAt ?? null,
          channelId: v.snippet.channelId ?? null,
          thumbnailUrl: th?.medium?.url ?? th?.default?.url ?? null,
        };
      });
    },

    async aturStatusModerasi(ids, status, o = {}) {
      if (ids.length === 0) return;
      if (ids.length > 50) throw new Error("comments.setModerationStatus: maksimal 50 ID per panggilan");
      if (o.banAuthor && status !== "rejected") throw new Error("banAuthor hanya boleh dengan status rejected");
      const prioritas = o.prioritas ?? (status === "published" ? "pemulihan" : "komentar_hapus");
      await panggil(
        "comments.setModerationStatus",
        prioritas,
        "POST",
        "comments/setModerationStatus",
        { id: ids.join(","), moderationStatus: status, banAuthor: o.banAuthor ? "true" : undefined },
        KosongSchema,
      );
    },
  };
}

function keThread(t: z.infer<typeof ThreadSchema>): ThreadYT {
  const videoId = t.snippet.videoId;
  return {
    id: t.id,
    videoId: videoId ?? null,
    totalReplyCount: t.snippet.totalReplyCount,
    teratas: keKomentar(t.snippet.topLevelComment, videoId),
    balasan: (t.replies?.comments ?? []).map((k) => keKomentar(k, videoId)),
  };
}
