/**
 * Kebijakan moderasi. Murni, tanpa I/O: masukannya skor Jev + hasil pra-filter +
 * pengaturan kreator, keluarannya aksi beserta alasannya.
 *
 * Ambang ada di sini (dan di pengaturan kreator), bukan di pertanyaan Jev, sehingga
 * mengubah ambang tidak perlu memanggil Jev ulang.
 */
import { z } from "zod";
import type { SkorJev } from "./klasifikasi.js";

export const PengaturanKebijakanSchema = z
  .object({
    /** auto = eksekusi; review = hapus diturunkan jadi review; dry_run = hanya dicatat. */
    mode: z.enum(["auto", "review", "dry_run"]).default("dry_run"),
    ambangHapus: z.number().min(0.5).max(1).default(0.9),
    ambangReview: z.number().min(0).max(1).default(0.6),
    /** Bila membahas_judol >= nilai ini, pesan tidak dihapus otomatis (masuk review). */
    ambangMembahas: z.number().min(0).max(1).default(0.3),
    autoBan: z.boolean().default(false),
    autoBanSetelah: z.number().int().min(1).max(50).default(3),
    /** Kirim spam non-judol (pinjol dsb.) ke antrean review. Default mati agar antrean tidak berisik. */
    reviewSpamLain: z.boolean().default(false),
  })
  .refine((p) => p.ambangReview <= p.ambangHapus, {
    message: "Ambang review harus lebih kecil atau sama dengan ambang hapus",
    path: ["ambangReview"],
  });
export type PengaturanKebijakan = z.infer<typeof PengaturanKebijakanSchema>;
export const PENGATURAN_BAWAAN: PengaturanKebijakan = PengaturanKebijakanSchema.parse({});

export type Aksi = "biarkan" | "review" | "hapus" | "hapus_ban";

export type Alasan =
  | "allowlist_penulis"
  | "blocklist_kreator"
  | "promosi_tinggi"
  | "promosi_tinggi_tapi_membahas"
  | "promosi_sedang"
  | "nama_akun_judol"
  | "spam_lain"
  | "di_bawah_ambang"
  | "auto_ban_pelanggaran"
  | "mode_review"
  | "mode_dry_run";

export interface MasukanKebijakan {
  /** null bila Jev tidak dipanggil (mis. kena blocklist). */
  skor: SkorJev | null;
  kenaBlocklist: boolean;
  penulisDiAllowlist: boolean;
  /** Jumlah pelanggaran penulis SEBELUM pesan ini, di kanal ini. */
  pelanggaranSebelumnya: number;
  pengaturan: PengaturanKebijakan;
}

export interface Keputusan {
  /** Aksi yang disarankan oleh kebijakan, sebelum mode diterapkan. */
  aksiKebijakan: Aksi;
  /** Aksi akhir setelah mode (review/dry_run) diterapkan. */
  aksi: Aksi;
  /** false pada dry_run: aksi hanya dicatat. */
  eksekusi: boolean;
  alasan: Alasan[];
  /** Pesan ini dihitung sebagai pelanggaran penulis (hanya bila dieksekusi). */
  hitungPelanggaran: boolean;
}

export function putuskan(m: MasukanKebijakan): Keputusan {
  const p = m.pengaturan;
  const alasan: Alasan[] = [];
  let aksi: Aksi;

  if (m.penulisDiAllowlist) {
    return { aksiKebijakan: "biarkan", aksi: "biarkan", eksekusi: false, alasan: ["allowlist_penulis"], hitungPelanggaran: false };
  }

  if (m.kenaBlocklist) {
    aksi = "hapus";
    alasan.push("blocklist_kreator");
  } else if (!m.skor) {
    // Tanpa skor dan tanpa blocklist tidak boleh menghapus apa pun.
    aksi = "biarkan";
    alasan.push("di_bawah_ambang");
  } else {
    const s = m.skor;
    if (s.promosi >= p.ambangHapus && s.membahas < p.ambangMembahas) {
      aksi = "hapus";
      alasan.push("promosi_tinggi");
    } else if (s.promosi >= p.ambangHapus) {
      aksi = "review";
      alasan.push("promosi_tinggi_tapi_membahas");
    } else if (s.promosi >= p.ambangReview) {
      aksi = "review";
      alasan.push("promosi_sedang");
    } else if (s.namaAkun !== null && s.namaAkun >= p.ambangHapus) {
      aksi = "review";
      alasan.push("nama_akun_judol");
    } else if (p.reviewSpamLain && s.kategori === "spam_lain" && s.kategoriProb.spam_lain >= p.ambangHapus) {
      aksi = "review";
      alasan.push("spam_lain");
    } else {
      aksi = "biarkan";
      alasan.push("di_bawah_ambang");
    }
  }

  if (aksi === "hapus" && p.autoBan && m.pelanggaranSebelumnya + 1 >= p.autoBanSetelah) {
    aksi = "hapus_ban";
    alasan.push("auto_ban_pelanggaran");
  }

  const aksiKebijakan = aksi;
  let eksekusi = aksi !== "biarkan";
  if (p.mode === "review" && (aksi === "hapus" || aksi === "hapus_ban")) {
    aksi = "review";
    alasan.push("mode_review");
  }
  if (p.mode === "dry_run") {
    eksekusi = false;
    if (aksi !== "biarkan") alasan.push("mode_dry_run");
  }
  // Review berarti masuk antrean di aplikasi, bukan memanggil YouTube.
  if (aksi === "review" || aksi === "biarkan") eksekusi = false;

  // Pelanggaran hanya dihitung bila penghapusan benar-benar dieksekusi.
  // Hapus dari antrean review dihitung terpisah oleh worker saat kreator menyetujuinya.
  const hitungPelanggaran = eksekusi && (aksi === "hapus" || aksi === "hapus_ban");
  return { aksiKebijakan, aksi, eksekusi, alasan, hitungPelanggaran };
}
