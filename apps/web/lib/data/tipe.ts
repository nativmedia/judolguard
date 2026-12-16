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

export interface SumberData {
  daftarChannel(): Promise<ChannelRingkas[]>;
  pengaturan(channelId: string): Promise<BarisPengaturan | null>;
  statistik(channelId: string, hari: number): Promise<StatHari[]>;
  keputusan(channelId: string, o: { filter: FilterFeed; halaman: number; perHalaman: number }): Promise<HalamanKeputusan>;
  antreanReview(channelId: string, o: { halaman: number; perHalaman: number }): Promise<HalamanKeputusan>;
  aturanKata(channelId: string): Promise<BarisAturanKata[]>;
  aturanPenulis(channelId: string): Promise<BarisAturanPenulis[]>;
}

export type HasilAksi = { ok: true; pesan: string; jumlah?: number } | { ok: false; pesan: string };
