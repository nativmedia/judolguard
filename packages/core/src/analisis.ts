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
  pesan: PesanMasuk & { penulisId?: string },
  ctx: KonteksAnalisis,
): Promise<HasilAnalisis> {
  const teks = normalisasi(pesan.teks);
  const penulis = normalisasi(teksPenulis(pesan.penulis));
  const pf = prafilter({ teks, penulis, aturan: ctx.aturan });
  const allow = ctx.penulisAllowlist ?? new Set<string>();
  const penulisDiAllowlist =
    (pesan.penulisId !== undefined && allow.has(pesan.penulisId)) ||
    allow.has(pesan.penulis.namaTampilan) ||
    (pesan.penulis.handle != null && allow.has(pesan.penulis.handle));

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
