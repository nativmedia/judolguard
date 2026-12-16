/**
 * Pipeline lengkap untuk satu pesan: normalisasi -> pra-filter -> Jev -> kebijakan.
 * Dipakai worker (Fase 2/3) dan skrip evaluasi (Fase 1).
 */
import type { KlienJev } from "./jev.js";
import { normalisasi, type HasilNormalisasi } from "./normalize.js";
import { prafilter, type AturanKataInput, type HasilPrafilter } from "./prefilter.js";
import { klasifikasi, VARIAN_BAWAAN, type PesanMasuk, type SkorJev, type VarianPertanyaan } from "./klasifikasi.js";
import { putuskan, type Keputusan, type PengaturanKebijakan } from "./kebijakan.js";

export interface KonteksAnalisis {
  klien: KlienJev;
  pengaturan: PengaturanKebijakan;
  aturan?: AturanKataInput[];
  /** ID kanal penulis atau nama yang di-allowlist kreator. */
  penulisAllowlist?: Set<string>;
  /** ID kanal penulis atau nama yang diblokir kreator: dihapus tanpa memanggil Jev. */
  penulisBlocklist?: Set<string>;
  /** Pakai aturan pra-filter bawaan selain aturan kreator. Default true. */
  pakaiAturanBawaan?: boolean;
  /** Jumlah pelanggaran penulis sebelumnya di kanal ini. */
  pelanggaranSebelumnya?: number;
  varian?: VarianPertanyaan;
}

export interface HasilAnalisis {
  teks: HasilNormalisasi;
  penulis: HasilNormalisasi;
  prafilter: HasilPrafilter;
  skor: SkorJev | null;
  keputusan: Keputusan;
}

export function teksPenulis(p: PesanMasuk["penulis"]): string {
  return [p.namaTampilan, p.handle].filter(Boolean).join(" ");
}

export async function analisis(
  pesan: PesanMasuk & { penulisId?: string | null },
  ctx: KonteksAnalisis,
): Promise<HasilAnalisis> {
  const teks = normalisasi(pesan.teks);
  const penulis = normalisasi(teksPenulis(pesan.penulis));
  const pf = prafilter({ teks, penulis, aturan: ctx.aturan, pakaiBawaan: ctx.pakaiAturanBawaan });
  const cocokPenulis = (daftar: Set<string> | undefined): boolean =>
    daftar !== undefined &&
    ((pesan.penulisId != null && daftar.has(pesan.penulisId)) ||
      daftar.has(pesan.penulis.namaTampilan) ||
      (pesan.penulis.handle != null && daftar.has(pesan.penulis.handle)));
  const penulisDiAllowlist = cocokPenulis(ctx.penulisAllowlist);
  const penulisDiblokir = !penulisDiAllowlist && cocokPenulis(ctx.penulisBlocklist);
  if (penulisDiblokir) {
    pf.kenaBlocklist = true;
    pf.tanda.push({ label: "penulis_diblokir", jenis: "blocklist", target: "penulis", bobot: "kuat", cuplikan: pesan.penulis.namaTampilan });
  }

  // Jev tidak dipanggil bila penulis di-allowlist atau pesan kena blocklist kreator (hemat biaya).
  const skor =
    penulisDiAllowlist || pf.kenaBlocklist
      ? null
      : await klasifikasi(ctx.klien, pesan, teks, penulis, pf.tanda, ctx.varian ?? VARIAN_BAWAAN);

  const keputusan = putuskan({
    skor,
    kenaBlocklist: pf.kenaBlocklist,
    penulisDiAllowlist,
    pelanggaranSebelumnya: ctx.pelanggaranSebelumnya ?? 0,
    pengaturan: ctx.pengaturan,
  });
  return { teks, penulis, prafilter: pf, skor, keputusan };
}
