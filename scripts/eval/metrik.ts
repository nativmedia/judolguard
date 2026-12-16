import type { SkorJev } from "@judolguard/core";
import type { ContohDataset } from "./dataset.js";

export interface Prediksi {
  contoh: ContohDataset;
  skor: SkorJev | null;
}

export interface Metrik {
  ambang: number;
  tp: number;
  fp: number;
  fn: number;
  tn: number;
  review: number;
  salah: Array<Prediksi & { jenisSalah: "FP" | "FN" }>;
}

/**
 * Hitung FP/FN untuk aturan hapus otomatis: promosi >= ambang dan membahas < ambangMembahas.
 * Prediksi yang gagal (skor null) dihitung "tidak dihapus", sama seperti di produksi.
 */
export function hitungMetrik(prediksi: Prediksi[], ambang: number, ambangMembahas: number): Metrik {
  const m: Metrik = { ambang, tp: 0, fp: 0, fn: 0, tn: 0, review: 0, salah: [] };
  for (const p of prediksi) {
    const hapus = p.skor !== null && p.skor.promosi >= ambang && p.skor.membahas < ambangMembahas;
    const harus = p.contoh.harapan === "hapus";
    if (hapus && harus) m.tp++;
    else if (hapus && !harus) {
      m.fp++;
      m.salah.push({ ...p, jenisSalah: "FP" });
    } else if (!hapus && harus) {
      m.fn++;
      m.salah.push({ ...p, jenisSalah: "FN" });
    } else m.tn++;
    if (!hapus && p.skor !== null && p.skor.promosi >= 0.6) m.review++;
  }
  return m;
}
