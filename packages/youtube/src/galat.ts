/**
 * Pemetaan error YouTube Data API v3 ke kategori yang bisa ditindaklanjuti worker.
 * Sumber: https://developers.google.com/youtube/v3/docs/errors (dicek 16 Des 2026) dan
 * https://developers.google.com/youtube/v3/docs/core_errors (accessNotConfigured, dicek 16 Des 2026).
 */
import { z } from "zod";

export type KategoriGalat =
  /** quotaExceeded: kuota harian project habis, berhenti sampai reset tengah malam PT. */
  | "kuota_habis"
  /** rateLimitExceeded: terlalu cepat, coba lagi nanti. */
  | "batas_laju"
  /** 401: access token kedaluwarsa/tidak sah, segarkan lalu ulangi sekali. */
  | "token"
  /** forbidden / insufficientPermissions: akun tidak berhak memoderasi channel ini. */
  | "tanpa_izin"
  /**
   * accessNotConfigured (403): YouTube Data API v3 belum diaktifkan di project Google Cloud,
   * atau project diblokir/ditandai untuk dihapus. Masalah konfigurasi pemilik aplikasi, bukan channel.
   */
  | "api_nonaktif"
  /** Channel/akun ditangguhkan, ditutup, atau akun bukan channel. */
  | "channel_bermasalah"
  | "komentar_nonaktif"
  | "tidak_ditemukan"
  | "live_berakhir"
  /** 5xx, processingFailure, backendError, jaringan: sementara, boleh diulang. */
  | "sementara"
  | "permintaan_salah"
  | "lain";

const BodyGalatGoogle = z.object({
  error: z.object({
    code: z.number().optional(),
    message: z.string().optional(),
    errors: z.array(z.object({ reason: z.string().optional(), domain: z.string().optional(), message: z.string().optional() })).optional(),
    status: z.string().optional(),
  }),
});

const PETA_ALASAN: Record<string, KategoriGalat> = {
  quotaExceeded: "kuota_habis",
  dailyLimitExceeded: "kuota_habis",
  rateLimitExceeded: "batas_laju",
  userRateLimitExceeded: "batas_laju",
  authorizationRequired: "token",
  authError: "token",
  accessNotConfigured: "api_nonaktif",
  forbidden: "tanpa_izin",
  insufficientPermissions: "tanpa_izin",
  channelSuspended: "channel_bermasalah",
  channelClosed: "channel_bermasalah",
  authenticatedUserAccountSuspended: "channel_bermasalah",
  authenticatedUserAccountClosed: "channel_bermasalah",
  authenticatedUserNotChannel: "channel_bermasalah",
  youtubeSignupRequired: "channel_bermasalah",
  commentsDisabled: "komentar_nonaktif",
  commentNotFound: "tidak_ditemukan",
  videoNotFound: "tidak_ditemukan",
  channelNotFound: "tidak_ditemukan",
  commentThreadNotFound: "tidak_ditemukan",
  liveChatNotFound: "tidak_ditemukan",
  notFound: "tidak_ditemukan",
  liveChatEnded: "live_berakhir",
  liveChatDisabled: "live_berakhir",
  processingFailure: "sementara",
  backendError: "sementara",
  internalError: "sementara",
  invalidModerationStatus: "permintaan_salah",
  banWithoutReject: "permintaan_salah",
  operationNotSupported: "permintaan_salah",
  badRequest: "permintaan_salah",
  invalidParameter: "permintaan_salah",
};

export class YouTubeError extends Error {
  readonly name = "YouTubeError";
  constructor(
    message: string,
    readonly status: number | null,
    readonly alasan: string | null,
    readonly kategori: KategoriGalat,
    readonly method: string,
  ) {
    super(message);
  }

  get bisaDiulang(): boolean {
    return this.kategori === "sementara" || this.kategori === "batas_laju";
  }
}

/** Baca body error Google ({ error: { code, message, errors: [{ reason }] } }). */
export function bacaGalat(method: string, status: number, body: unknown): YouTubeError {
  const parsed = BodyGalatGoogle.safeParse(body);
  const alasan = parsed.success ? (parsed.data.error.errors?.[0]?.reason ?? null) : null;
  const pesan = parsed.success ? (parsed.data.error.message ?? `HTTP ${status}`) : `HTTP ${status}`;
  let kategori: KategoriGalat = (alasan && PETA_ALASAN[alasan]) || "lain";
  if (kategori === "lain") {
    if (status === 401) kategori = "token";
    else if (status === 429) kategori = "batas_laju";
    else if (status >= 500) kategori = "sementara";
    else if (status === 404) kategori = "tidak_ditemukan";
    else if (status === 400) kategori = "permintaan_salah";
  }
  return new YouTubeError(`${method}: ${pesan}`, status, alasan, kategori, method);
}

/** Pesan singkat berbahasa Indonesia untuk ditampilkan ke kreator. */
export function pesanGalat(e: YouTubeError): string {
  switch (e.kategori) {
    case "kuota_habis":
      return "Kuota harian YouTube API habis. Pemantauan lanjut otomatis setelah kuota direset (tengah malam waktu Pasifik: 15.00 WIB, atau 14.00 WIB saat musim panas AS).";
    case "batas_laju":
      return "YouTube meminta jeda sebentar. Akan dicoba lagi otomatis.";
    case "token":
      return "Sesi YouTube kedaluwarsa. Akan diperbarui otomatis.";
    case "tanpa_izin":
      return "Akun Google ini tidak punya izin memoderasi komentar di channel tersebut.";
    case "api_nonaktif":
      return "YouTube Data API v3 belum aktif di project Google Cloud aplikasi ini. Aktifkan di Google Cloud Console > APIs & Services > Library.";
    case "channel_bermasalah":
      return "Channel atau akun YouTube sedang ditangguhkan/ditutup, atau akun belum punya channel.";
    case "komentar_nonaktif":
      return "Komentar dinonaktifkan untuk video ini.";
    case "tidak_ditemukan":
      return "Komentar atau video sudah tidak ada (mungkin sudah dihapus).";
    case "live_berakhir":
      return "Live chat sudah berakhir atau dinonaktifkan.";
    case "sementara":
      return "Gangguan sementara di YouTube. Akan dicoba lagi otomatis.";
    case "permintaan_salah":
      return "Permintaan ke YouTube ditolak karena parameter tidak valid.";
    default:
      return "Terjadi kesalahan saat menghubungi YouTube.";
  }
}
