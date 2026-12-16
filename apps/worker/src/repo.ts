/**
 * Antarmuka akses data worker. Implementasi Postgres ada di repo-pg.ts; implementasi
 * memori (untuk tes) ada di test/repo-memori.ts. Logika worker hanya bergantung pada
 * antarmuka ini sehingga bisa diuji tanpa database dan tanpa YouTube.
 */
import type {
  BarisAturanKata,
  BarisPengaturan,
  StatusChannel,
  StatusKeputusan,
  StatusYouTube,
  AksiKeputusan,
  ModeChannel,
} from "@judolguard/db";

export interface ChannelPindai {
  id: string;
  ytChannelId: string;
  judul: string;
  status: StatusChannel;
  cursorKomentar: string | null;
  lastThreadRecheckAt: string | null;
}

export interface KonteksChannel {
  pengaturan: BarisPengaturan;
  aturanKata: BarisAturanKata[];
  penulisAllow: string[];
  penulisBlock: string[];
}

export interface ThreadDisimpan {
  id: string;
  videoId: string | null;
  publishedAt: string | null;
  totalReplyCount: number;
  /** Jumlah balasan yang sudah diambil dan disimpan. Tidak pernah diturunkan. */
  balasanTerperiksa: number;
}

export interface ThreadRecheck {
  id: string;
  totalReplyCount: number;
  balasanTerperiksa: number;
}

export interface PesanBaru {
  channelId: string;
  sumber: "komentar" | "live_chat";
  ytId: string;
  ytParentId: string | null;
  ytVideoId: string | null;
  authorChannelId: string | null;
  authorNama: string;
  authorHandle: string | null;
  authorAvatarUrl: string | null;
  teksAsli: string;
  teksNormal: string;
  jejak: string[];
  publishedAt: string | null;
}

export interface PesanAnalisis {
  id: string;
  channelId: string;
  sumber: "komentar" | "live_chat";
  ytVideoId: string | null;
  authorChannelId: string | null;
  authorNama: string;
  authorHandle: string | null;
  teksAsli: string;
  judulVideo: string | null;
}

export interface KeputusanBaru {
  messageId: string;
  channelId: string;
  authorChannelId: string | null;
  prafilter: unknown;
  model: string | null;
  jawaban: unknown;
  promosi: number | null;
  membahas: number | null;
  kategori: string | null;
  kategoriProb: Record<string, number> | null;
  namaAkun: number | null;
  versiKebijakan: string;
  mode: ModeChannel;
  aksiKebijakan: AksiKeputusan;
  aksi: AksiKeputusan;
  alasan: string[];
  eksekusi: boolean;
  status: StatusKeputusan;
  targetYt: StatusYouTube | null;
  banPenulis: boolean;
  hitungPelanggaran: boolean;
  usage: { model: string; inputTokens: number; outputTokens: number } | null;
}

export interface KeputusanAntre {
  id: string;
  channelId: string;
  ytCommentId: string;
  authorChannelId: string | null;
  targetYt: StatusYouTube;
  banPenulis: boolean;
  percobaan: number;
}

/** Permintaan "Cek video" yang diklaim worker. */
export interface PemeriksaanVideo {
  id: string;
  channelId: string;
  ytVideoId: string;
}

/** Komentar terdeteksi di video channel lain (laporan saja, tidak dimoderasi). */
export interface ItemLaporan {
  ytCommentId: string;
  ytParentId: string | null;
  authorNama: string;
  authorHandle: string | null;
  teks: string;
  publishedAt: string | null;
  hasil: "judol" | "review";
  promosi: number | null;
  alasan: string[];
}

export interface HasilPemeriksaan {
  status: "selesai" | "gagal";
  milikSendiri: boolean | null;
  judulVideo: string | null;
  thumbnailUrl: string | null;
  komentarDibaca: number;
  komentarBaru: number;
  terpotong: boolean;
  judol: number;
  review: number;
  galat: string | null;
}

export interface Repo {
  channelJatuhTempo(intervalMenit: number, batas: number): Promise<string[]>;
  ambilChannel(id: string): Promise<ChannelPindai | null>;
  ambilRahasia(channelId: string): Promise<string | null>;
  setStatusChannel(id: string, status: StatusChannel, pesan: string | null): Promise<void>;
  catatPollKomentar(id: string, o: { cursor: string | null; recheckAt: Date | null }): Promise<void>;
  ambilKonteks(channelId: string): Promise<KonteksChannel | null>;

  judulVideo(ids: string[]): Promise<Map<string, string>>;
  simpanVideo(channelId: string, video: { id: string; judul: string; publishedAt: string | null }[]): Promise<void>;

  /**
   * Upsert thread. aktif_terakhir_at diperbarui bila thread baru atau jumlah balasannya bertambah.
   */
  simpanThread(channelId: string, thread: ThreadDisimpan[]): Promise<void>;
  /** Thread yang aktif sejak `sejak`, terbaru dulu. */
  threadUntukDicek(channelId: string, sejak: Date, batas: number): Promise<ThreadRecheck[]>;

  /** Simpan pesan; yang sudah ada (sumber + yt_id) dilewati. Kembalikan ID pesan yang baru. */
  simpanPesan(pesan: PesanBaru[]): Promise<string[]>;
  pesanUntukAnalisis(ids: string[]): Promise<PesanAnalisis[]>;
  /** Pesan tanpa keputusan yang lebih tua dari `lebihLamaDetik` (Jev sempat gagal). */
  pesanTertunda(lebihLamaDetik: number, batas: number): Promise<PesanAnalisis[]>;
  jumlahPelanggaran(channelId: string, authorChannelId: string): Promise<number>;
  simpanKeputusan(k: KeputusanBaru): Promise<string>;

  ambilAntre(batas: number): Promise<KeputusanAntre[]>;
  tandaiDieksekusi(ids: string[], statusYt: StatusYouTube, banPenulis: boolean): Promise<void>;
  tandaiGagal(ids: string[], error: string, cobaLagiAt: Date | null): Promise<void>;
  tundaAntre(ids: string[], cobaLagiAt: Date, error: string | null): Promise<void>;

  /**
   * Ambil permintaan cek video berstatus 'antre' (atau 'berjalan' yang macet > 30 menit),
   * ubah menjadi 'berjalan', terlama dulu.
   */
  klaimPemeriksaanVideo(batas: number): Promise<PemeriksaanVideo[]>;
  selesaikanPemeriksaanVideo(id: string, h: HasilPemeriksaan, item: ItemLaporan[]): Promise<void>;
  /** Hitung komentar video ini (milik channel) yang terdeteksi judol / menunggu review. */
  ringkasanVideo(channelId: string, ytVideoId: string): Promise<{ judol: number; review: number }>;
  catatPemakaianJev(channelId: string, usage: { model: string; inputTokens: number; outputTokens: number }): Promise<void>;

  catatError(channelId: string | null, sumber: string, kode: string | null, pesan: string, konteks?: unknown): Promise<void>;
  /** Hapus data YouTube yang lebih tua dari 30 hari dan channel yang izinnya dicabut > 7 hari. */
  bersihkanDataLama(): Promise<Record<string, number>>;
}
