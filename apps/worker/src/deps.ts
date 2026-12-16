import type { KlienJev } from "@judolguard/core";
import type { KlienYouTube } from "@judolguard/youtube";
import type { Log } from "./log.js";
import type { Repo } from "./repo.js";

export interface OpsiPemindaian {
  /** Halaman commentThreads (100 thread) maksimal per pemindaian biasa. */
  maksHalaman: number;
  /** Halaman pada pemindaian pertama sebuah channel (riwayat lama tidak disapu semua). */
  maksHalamanAwal: number;
  /** Halaman comments.list (100 balasan) maksimal per thread. */
  maksHalamanBalasan: number;
  /** Tumpang tindih watermark, menit, untuk komentar yang terlambat muncul di API. */
  tumpangTindihMenit: number;
  /** Seberapa sering thread lama dicek ulang balasannya, menit. */
  intervalCekUlangMenit: number;
  /** Thread yang aktif dalam N hari terakhir ikut dicek ulang. */
  cekUlangHari: number;
  /** Maksimal thread yang dicek ulang per putaran (kelipatan 50 = 1 unit per 50). */
  maksThreadCekUlang: number;
  /**
   * Setelah pemindaian pertama, komentar yang terbit lebih dari N hari lalu tidak disimpan
   * ulang. Harus lebih kecil dari masa simpan pesan (30 hari). Lihat keputusan 0005.
   */
  batasUmurKomentarHari: number;
  /** Cek video: halaman commentThreads (100 thread) maksimal per pemeriksaan. */
  maksHalamanCekVideo: number;
  /** Cek video channel lain (laporan saja): komentar maksimal yang dianalisis Jev. */
  maksKomentarCekVideoLain: number;
  jevKonkurensi: number;
}

export const OPSI_BAWAAN: OpsiPemindaian = {
  maksHalaman: 5,
  maksHalamanAwal: 2,
  maksHalamanBalasan: 3,
  tumpangTindihMenit: 10,
  intervalCekUlangMenit: 10,
  cekUlangHari: 3,
  maksThreadCekUlang: 100,
  batasUmurKomentarHari: 28,
  maksHalamanCekVideo: 10,
  maksKomentarCekVideoLain: 300,
  jevKonkurensi: 4,
};

export interface DepsWorker {
  repo: Repo;
  /** Klien YouTube yang memakai token & kuota channel tersebut. */
  youtube: (channelId: string) => KlienYouTube;
  jev: KlienJev;
  log: Log;
  sekarang: () => Date;
  opsi: OpsiPemindaian;
}
