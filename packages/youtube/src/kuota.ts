/**
 * Pencatat kuota YouTube Data API.
 *
 * Kuota default 10.000 unit/hari dipakai bersama SEMUA kreator dalam satu project
 * Google Cloud, dan reset tengah malam waktu Pasifik (PT). Setiap panggilan memesan
 * unit dulu (atomik di database), baru dijalankan. Unit tetap terhitung walau panggilan
 * gagal, sesuai aturan YouTube: "All API requests, including invalid requests, incur a
 * quota cost of at least one point."
 *
 * Prioritas: tiap jenis pekerjaan hanya boleh memakai kuota sampai persentase tertentu
 * dari batas harian. Sisa di atasnya menjadi cadangan untuk pekerjaan yang lebih penting
 * (memulihkan komentar yang salah hapus, lalu live chat).
 *
 * Biaya per method: https://developers.google.com/youtube/v3/determine_quota_cost (dicek 16 Des 2026).
 */

export const BIAYA = {
  "channels.list": 1,
  "videos.list": 1,
  "commentThreads.list": 1,
  "comments.list": 1,
  "comments.setModerationStatus": 50,
  "liveBroadcasts.list": 1,
  "liveChatMessages.list": 5,
  "liveChatMessages.streamList": 5,
  "liveChatMessages.delete": 20,
  "liveChatBans.insert": 200,
} as const;
export type MethodYouTube = keyof typeof BIAYA;

export type Prioritas =
  | "pemulihan"
  | "koneksi"
  | "live_hapus"
  | "live_baca"
  | "komentar_hapus"
  | "komentar_baca"
  | "deteksi_live";

/** Batas pemakaian per prioritas, sebagai pecahan dari kuota harian. */
export const BATAS_PRIORITAS: Record<Prioritas, number> = {
  // Memulihkan komentar yang keliru disembunyikan selalu boleh: salah hapus paling merugikan.
  pemulihan: 1,
  // Menghubungkan channel (channels.list, 1 unit) agar kreator baru tidak tertolak.
  koneksi: 1,
  live_hapus: 1,
  live_baca: 0.95,
  komentar_hapus: 0.9,
  // Di bawah 20% sisa kuota, polling komentar dan deteksi live ditunda.
  komentar_baca: 0.8,
  deteksi_live: 0.8,
};

export const KUOTA_HARIAN_BAWAAN = 10_000;

/** Tanggal (YYYY-MM-DD) menurut waktu Pasifik, zona reset kuota YouTube. */
export function hariPasifik(waktu: Date): string {
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return f.format(waktu);
}

export interface EntriKuota {
  hariPt: string;
  method: MethodYouTube;
  unit: number;
  channelId: string | null;
  prioritas: Prioritas;
  sukses: boolean;
  kodeError: string | null;
}

export interface RingkasanKuota {
  hariPt: string;
  terpakai: number;
  batas: number;
  habis: boolean;
}

/** Tempat menyimpan pemakaian. Implementasi Postgres ada di apps/worker. */
export interface PenyimpananKuota {
  /**
   * Tambah pemakaian `unit` secara atomik hanya bila hasilnya <= batasEfektif dan hari itu
   * belum ditandai habis. Kembalikan true bila berhasil dipesan.
   */
  pesan(hariPt: string, unit: number, batasHarian: number, batasEfektif: number): Promise<boolean>;
  catat(entri: EntriKuota): Promise<void>;
  tandaiHabis(hariPt: string, batasHarian: number): Promise<void>;
  ringkasan(hariPt: string, batasHarian: number): Promise<RingkasanKuota>;
}

export class KuotaTidakCukupError extends Error {
  readonly name = "KuotaTidakCukupError";
  constructor(
    readonly method: MethodYouTube,
    readonly prioritas: Prioritas,
    readonly hariPt: string,
  ) {
    super(`Kuota tidak cukup untuk ${method} (prioritas ${prioritas}, hari PT ${hariPt})`);
  }
}

export interface TiketKuota {
  hariPt: string;
  method: MethodYouTube;
  unit: number;
  prioritas: Prioritas;
  channelId: string | null;
}

export interface OpsiPencatatKuota {
  penyimpanan: PenyimpananKuota;
  batasHarian?: number;
  sekarang?: () => Date;
}

export class PencatatKuota {
  readonly batasHarian: number;
  private readonly simpan: PenyimpananKuota;
  private readonly sekarang: () => Date;

  constructor(opsi: OpsiPencatatKuota) {
    this.simpan = opsi.penyimpanan;
    this.batasHarian = opsi.batasHarian ?? KUOTA_HARIAN_BAWAAN;
    this.sekarang = opsi.sekarang ?? (() => new Date());
  }

  /** Batas atas pemakaian (unit) untuk prioritas tertentu. */
  batasUntuk(prioritas: Prioritas): number {
    return Math.floor(this.batasHarian * BATAS_PRIORITAS[prioritas]);
  }

  /** Pesan unit sebelum memanggil API. Melempar KuotaTidakCukupError bila ditolak. */
  async pesan(method: MethodYouTube, prioritas: Prioritas, channelId: string | null = null, kali = 1): Promise<TiketKuota> {
    const hariPt = hariPasifik(this.sekarang());
    const unit = BIAYA[method] * kali;
    const ok = await this.simpan.pesan(hariPt, unit, this.batasHarian, this.batasUntuk(prioritas));
    if (!ok) throw new KuotaTidakCukupError(method, prioritas, hariPt);
    return { hariPt, method, unit, prioritas, channelId };
  }

  /** Catat hasil panggilan ke buku besar (untuk dasbor admin). */
  async selesai(tiket: TiketKuota, sukses: boolean, kodeError: string | null = null): Promise<void> {
    await this.simpan.catat({ ...tiket, sukses, kodeError });
  }

  /** YouTube membalas quotaExceeded: anggap kuota hari ini habis untuk semua prioritas. */
  async tandaiHabis(): Promise<void> {
    await this.simpan.tandaiHabis(hariPasifik(this.sekarang()), this.batasHarian);
  }

  async ringkasan(): Promise<RingkasanKuota> {
    return this.simpan.ringkasan(hariPasifik(this.sekarang()), this.batasHarian);
  }
}

/** Penyimpanan di memori: untuk tes dan pengembangan lokal (satu proses saja). */
export class PenyimpananKuotaMemori implements PenyimpananKuota {
  readonly hari = new Map<string, { terpakai: number; batas: number; habis: boolean }>();
  readonly entri: EntriKuota[] = [];

  private baris(hariPt: string, batasHarian: number) {
    let b = this.hari.get(hariPt);
    if (!b) {
      b = { terpakai: 0, batas: batasHarian, habis: false };
      this.hari.set(hariPt, b);
    }
    return b;
  }

  async pesan(hariPt: string, unit: number, batasHarian: number, batasEfektif: number): Promise<boolean> {
    const b = this.baris(hariPt, batasHarian);
    if (b.habis || b.terpakai + unit > batasEfektif) return false;
    b.terpakai += unit;
    return true;
  }

  async catat(e: EntriKuota): Promise<void> {
    this.entri.push(e);
  }

  async tandaiHabis(hariPt: string, batasHarian: number): Promise<void> {
    const b = this.baris(hariPt, batasHarian);
    b.habis = true;
    b.terpakai = Math.max(b.terpakai, b.batas);
  }

  async ringkasan(hariPt: string, batasHarian: number): Promise<RingkasanKuota> {
    const b = this.baris(hariPt, batasHarian);
    return { hariPt, terpakai: b.terpakai, batas: b.batas, habis: b.habis };
  }
}
