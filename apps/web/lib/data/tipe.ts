import type {
  AksiKeputusan,
  BarisAturanKata,
  BarisAturanPenulis,
  BarisPengaturan,
  ModeChannel,
  StatusChannel,
  StatusKeputusan,
  StatusYouTube,
} from "@judolguard/db";

export interface Pengguna {
  id: string;
  email: string | null;
  nama: string | null;
  avatarUrl: string | null;
}

export interface ChannelRingkas {
  id: string;
  ytChannelId: string;
  judul: string;
  handle: string | null;
  thumbnailUrl: string | null;
  status: StatusChannel;
  statusPesan: string | null;
  onboardingSelesai: boolean;
  pindaiTerakhir: string | null;
  mode: ModeChannel | null;
  aktif: boolean;
}

export interface ItemKeputusan {
  id: string;
  createdAt: string;
  status: StatusKeputusan;
  statusYt: StatusYouTube | null;
  aksi: AksiKeputusan;
  aksiKebijakan: AksiKeputusan;
  mode: ModeChannel;
  alasan: string[];
  promosi: number | null;
  membahas: number | null;
  kategori: string | null;
  error: string | null;
  banPenulis: boolean;
  pesan: {
    sumber: "komentar" | "live_chat";
    ytId: string;
    ytParentId: string | null;
    ytVideoId: string | null;
    teks: string;
    penulisNama: string;
    penulisHandle: string | null;
    penulisChannelId: string | null;
    penulisAvatar: string | null;
    publishedAt: string | null;
  };
  video: { id: string; judul: string } | null;
}

export interface StatHari {
  hari: string;
  diperiksa: number;
  disembunyikan: number;
  dryRun: number;
  menungguReview: number;
  dipulihkan: number;
}

export type FilterFeed = "semua" | "disembunyikan" | "dry_run" | "dipulihkan" | "gagal" | "dibiarkan";

export interface HalamanKeputusan {
  item: ItemKeputusan[];
  total: number;
  halaman: number;
  perHalaman: number;
}

export type StatusPemeriksaan = "antre" | "berjalan" | "selesai" | "gagal";

/** Satu permintaan "Cek video" (tabel video_checks). */
export interface Pemeriksaan {
  id: string;
  ytVideoId: string;
  status: StatusPemeriksaan;
  /** true: video channel ini (ditindak sesuai mode). false: video channel lain (laporan saja). null: belum diketahui. */
  milikSendiri: boolean | null;
  judulVideo: string | null;
  thumbnailUrl: string | null;
  komentarDibaca: number;
  komentarBaru: number;
  terpotong: boolean;
  judol: number;
  review: number;
  galat: string | null;
  createdAt: string;
  selesaiAt: string | null;
}

/** Komentar yang ditandai pada video channel lain (tabel video_check_items). */
export interface ItemLaporanVideo {
  ytCommentId: string;
  ytParentId: string | null;
  penulisNama: string;
  penulisHandle: string | null;
  teks: string;
  publishedAt: string | null;
  hasil: "judol" | "review";
  promosi: number | null;
  alasan: string[];
}

export interface OpsiKeputusan {
  filter: FilterFeed;
  halaman: number;
  perHalaman: number;
  /** Hanya komentar di video ini (ID video YouTube). */
  video?: string | null;
}

export interface SumberData {
  daftarChannel(): Promise<ChannelRingkas[]>;
  pengaturan(channelId: string): Promise<BarisPengaturan | null>;
  statistik(channelId: string, hari: number): Promise<StatHari[]>;
  keputusan(channelId: string, o: OpsiKeputusan): Promise<HalamanKeputusan>;
  antreanReview(channelId: string, o: { halaman: number; perHalaman: number }): Promise<HalamanKeputusan>;
  aturanKata(channelId: string): Promise<BarisAturanKata[]>;
  aturanPenulis(channelId: string): Promise<BarisAturanPenulis[]>;
  daftarPemeriksaan(channelId: string, batas: number): Promise<Pemeriksaan[]>;
  pemeriksaan(channelId: string, id: string): Promise<Pemeriksaan | null>;
  laporanVideo(channelId: string, checkId: string): Promise<ItemLaporanVideo[]>;
  /** Judul video yang tersimpan (untuk saringan per video di Riwayat aksi). */
  judulVideo(channelId: string, ytVideoId: string): Promise<string | null>;
}

export type HasilAksi = { ok: true; pesan: string; jumlah?: number } | { ok: false; pesan: string };
