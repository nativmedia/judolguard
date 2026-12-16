import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { BarisAturanKata, BarisAturanPenulis, BarisPengaturan, BarisStatistikHarian } from "@judolguard/db";
import type {
  ChannelRingkas,
  HalamanKeputusan,
  ItemKeputusan,
  ItemLaporanVideo,
  Pemeriksaan,
  StatHari,
  SumberData,
} from "./tipe";

const KOLOM_KEPUTUSAN = `id, created_at, status, status_yt, aksi, aksi_kebijakan, mode, alasan, promosi, membahas,
  kategori, error, ban_penulis,
  pesan:messages!inner (sumber, yt_id, yt_parent_id, yt_video_id, teks_asli, author_nama, author_handle,
    author_channel_id, author_avatar_url, published_at)`;

interface BarisKeputusanGabung {
  id: string;
  created_at: string;
  status: ItemKeputusan["status"];
  status_yt: ItemKeputusan["statusYt"];
  aksi: ItemKeputusan["aksi"];
  aksi_kebijakan: ItemKeputusan["aksiKebijakan"];
  mode: ItemKeputusan["mode"];
  alasan: string[] | null;
  promosi: number | null;
  membahas: number | null;
  kategori: string | null;
  error: string | null;
  ban_penulis: boolean;
  pesan: {
    sumber: "komentar" | "live_chat";
    yt_id: string;
    yt_parent_id: string | null;
    yt_video_id: string | null;
    teks_asli: string;
    author_nama: string;
    author_handle: string | null;
    author_channel_id: string | null;
    author_avatar_url: string | null;
    published_at: string | null;
  };
}

const KOLOM_PEMERIKSAAN = `id, yt_video_id, status, milik_sendiri, judul_video, thumbnail_url, komentar_dibaca,
  komentar_baru, terpotong, judol, review, galat, created_at, selesai_at`;

interface BarisPemeriksaan {
  id: string;
  yt_video_id: string;
  status: Pemeriksaan["status"];
  milik_sendiri: boolean | null;
  judul_video: string | null;
  thumbnail_url: string | null;
  komentar_dibaca: number;
  komentar_baru: number;
  terpotong: boolean;
  judol: number;
  review: number;
  galat: string | null;
  created_at: string;
  selesai_at: string | null;
}

function kePemeriksaan(b: BarisPemeriksaan): Pemeriksaan {
  return {
    id: b.id,
    ytVideoId: b.yt_video_id,
    status: b.status,
    milikSendiri: b.milik_sendiri,
    judulVideo: b.judul_video,
    thumbnailUrl: b.thumbnail_url,
    komentarDibaca: b.komentar_dibaca,
    komentarBaru: b.komentar_baru,
    terpotong: b.terpotong,
    judol: b.judol,
    review: b.review,
    galat: b.galat,
    createdAt: b.created_at,
    selesaiAt: b.selesai_at,
  };
}

function galat(konteks: string, e: { message: string } | null): never {
  throw new Error(`Gagal memuat ${konteks}: ${e?.message ?? "tidak diketahui"}`);
}

/** Sumber data dari Supabase atas nama pengguna (RLS membatasi ke channel miliknya). */
export function sumberSupabase(sb: SupabaseClient): SumberData {
  async function lengkapiVideo(baris: BarisKeputusanGabung[]): Promise<ItemKeputusan[]> {
    const ids = [...new Set(baris.map((b) => b.pesan.yt_video_id).filter((v): v is string => !!v))];
    const judul = new Map<string, string>();
    if (ids.length > 0) {
      const { data, error } = await sb.from("videos").select("yt_video_id, judul").in("yt_video_id", ids);
      if (error) galat("video", error);
      for (const v of data ?? []) judul.set(v.yt_video_id as string, v.judul as string);
    }
    return baris.map((b) => ({
      id: b.id,
      createdAt: b.created_at,
      status: b.status,
      statusYt: b.status_yt,
      aksi: b.aksi,
      aksiKebijakan: b.aksi_kebijakan,
      mode: b.mode,
      alasan: b.alasan ?? [],
      promosi: b.promosi,
      membahas: b.membahas,
      kategori: b.kategori,
      error: b.error,
      banPenulis: b.ban_penulis,
      pesan: {
        sumber: b.pesan.sumber,
        ytId: b.pesan.yt_id,
        ytParentId: b.pesan.yt_parent_id,
        ytVideoId: b.pesan.yt_video_id,
        teks: b.pesan.teks_asli,
        penulisNama: b.pesan.author_nama,
        penulisHandle: b.pesan.author_handle,
        penulisChannelId: b.pesan.author_channel_id,
        penulisAvatar: b.pesan.author_avatar_url,
        publishedAt: b.pesan.published_at,
      },
      video: b.pesan.yt_video_id ? { id: b.pesan.yt_video_id, judul: judul.get(b.pesan.yt_video_id) ?? "Video" } : null,
    }));
  }

  return {
    async daftarChannel() {
      const { data, error } = await sb
        .from("channels")
        .select(
          "id, yt_channel_id, judul, handle, thumbnail_url, status, status_pesan, onboarding_selesai, last_comment_poll_at, channel_settings (mode, aktif)",
        )
        .order("created_at");
      if (error) galat("channel", error);
      return (data ?? []).map((c): ChannelRingkas => {
        const s = (Array.isArray(c.channel_settings) ? c.channel_settings[0] : c.channel_settings) as
          | { mode: ChannelRingkas["mode"]; aktif: boolean }
          | null
          | undefined;
        return {
          id: c.id,
          ytChannelId: c.yt_channel_id,
          judul: c.judul,
          handle: c.handle,
          thumbnailUrl: c.thumbnail_url,
          status: c.status,
          statusPesan: c.status_pesan,
          onboardingSelesai: c.onboarding_selesai,
          pindaiTerakhir: c.last_comment_poll_at,
          mode: s?.mode ?? null,
          aktif: s?.aktif ?? false,
        };
      });
    },

    async pengaturan(channelId) {
      const { data, error } = await sb.from("channel_settings").select("*").eq("channel_id", channelId).maybeSingle();
      if (error) galat("pengaturan", error);
      return (data as BarisPengaturan | null) ?? null;
    },

    async statistik(channelId, hari) {
      const sejak = new Date(Date.now() - hari * 86_400_000).toISOString().slice(0, 10);
      const { data, error } = await sb
        .from("statistik_harian")
        .select("hari, diperiksa, disembunyikan, dry_run_akan_dihapus, menunggu_review, dipulihkan")
        .eq("channel_id", channelId)
        .gte("hari", sejak)
        .order("hari");
      if (error) galat("statistik", error);
      return ((data ?? []) as Omit<BarisStatistikHarian, "channel_id">[]).map(
        (r): StatHari => ({
          hari: r.hari,
          diperiksa: r.diperiksa,
          disembunyikan: r.disembunyikan,
          dryRun: r.dry_run_akan_dihapus,
          menungguReview: r.menunggu_review,
          dipulihkan: r.dipulihkan,
        }),
      );
    },

    async keputusan(channelId, { filter, halaman, perHalaman, video }) {
      let q = sb
        .from("decisions")
        .select(KOLOM_KEPUTUSAN, { count: "exact" })
        .eq("channel_id", channelId)
        .order("created_at", { ascending: false });
      // Saringan pada tabel yang di-embed (messages!inner) ikut menyaring baris keputusan.
      if (video) q = q.eq("pesan.yt_video_id", video);
      switch (filter) {
        case "disembunyikan":
          q = q.in("status_yt", ["heldForReview", "rejected"]);
          break;
        case "dry_run":
          q = q.eq("mode", "dry_run").in("aksi_kebijakan", ["hapus", "hapus_ban"]);
          break;
        case "dipulihkan":
          q = q.eq("status", "dipulihkan");
          break;
        case "gagal":
          q = q.eq("status", "gagal");
          break;
        case "dibiarkan":
          q = q.eq("aksi_kebijakan", "biarkan").is("status_yt", null);
          break;
        default:
          // Semua yang ditandai kebijakan, ditambah yang pernah diberi aksi manual.
          q = q.or("aksi_kebijakan.neq.biarkan,status_yt.not.is.null");
      }
      const dari = (halaman - 1) * perHalaman;
      const { data, error, count } = await q.range(dari, dari + perHalaman - 1);
      if (error) galat("riwayat aksi", error);
      const item = await lengkapiVideo((data ?? []) as unknown as BarisKeputusanGabung[]);
      return { item, total: count ?? item.length, halaman, perHalaman } satisfies HalamanKeputusan;
    },

    async antreanReview(channelId, { halaman, perHalaman }) {
      const dari = (halaman - 1) * perHalaman;
      const { data, error, count } = await sb
        .from("decisions")
        .select(KOLOM_KEPUTUSAN, { count: "exact" })
        .eq("channel_id", channelId)
        .eq("status", "menunggu_review")
        .order("promosi", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false })
        .range(dari, dari + perHalaman - 1);
      if (error) galat("antrean review", error);
      const item = await lengkapiVideo((data ?? []) as unknown as BarisKeputusanGabung[]);
      return { item, total: count ?? item.length, halaman, perHalaman };
    },

    async aturanKata(channelId) {
      const { data, error } = await sb
        .from("word_rules")
        .select("*")
        .eq("channel_id", channelId)
        .order("created_at", { ascending: false });
      if (error) galat("daftar kata", error);
      return (data ?? []) as BarisAturanKata[];
    },

    async aturanPenulis(channelId) {
      const { data, error } = await sb
        .from("author_rules")
        .select("*")
        .eq("channel_id", channelId)
        .order("created_at", { ascending: false });
      if (error) galat("daftar penulis", error);
      return (data ?? []) as BarisAturanPenulis[];
    },

    async daftarPemeriksaan(channelId, batas) {
      const { data, error } = await sb
        .from("video_checks")
        .select(KOLOM_PEMERIKSAAN)
        .eq("channel_id", channelId)
        .order("created_at", { ascending: false })
        .limit(batas);
      if (error) galat("riwayat cek video", error);
      return ((data ?? []) as BarisPemeriksaan[]).map(kePemeriksaan);
    },

    async pemeriksaan(channelId, id) {
      const { data, error } = await sb
        .from("video_checks")
        .select(KOLOM_PEMERIKSAAN)
        .eq("channel_id", channelId)
        .eq("id", id)
        .maybeSingle();
      if (error) galat("hasil cek video", error);
      return data ? kePemeriksaan(data as BarisPemeriksaan) : null;
    },

    async laporanVideo(channelId, checkId) {
      const { data, error } = await sb
        .from("video_check_items")
        .select("yt_comment_id, yt_parent_id, author_nama, author_handle, teks, published_at, hasil, promosi, alasan")
        .eq("channel_id", channelId)
        .eq("check_id", checkId)
        .order("id");
      if (error) galat("laporan video", error);
      return (data ?? []).map(
        (b): ItemLaporanVideo => ({
          ytCommentId: b.yt_comment_id,
          ytParentId: b.yt_parent_id,
          penulisNama: b.author_nama,
          penulisHandle: b.author_handle,
          teks: b.teks,
          publishedAt: b.published_at,
          hasil: b.hasil,
          promosi: b.promosi,
          alasan: b.alasan ?? [],
        }),
      );
    },

    async judulVideo(channelId, ytVideoId) {
      const { data, error } = await sb
        .from("videos")
        .select("judul")
        .eq("channel_id", channelId)
        .eq("yt_video_id", ytVideoId)
        .maybeSingle();
      if (error) galat("video", error);
      return (data?.judul as string | undefined) ?? null;
    },
  };
}
