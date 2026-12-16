/**
 * Evaluasi Jev pada dataset berlabel.
 *
 * Pemakaian:
 *   pnpm eval                       # varian bawaan, butuh OPENCODE_API_KEY di .env
 *   pnpm eval --varian semua        # bandingkan beberapa varian pertanyaan
 *   pnpm eval --offline             # tanpa Jev: cek dataset + cakupan pra-filter saja
 *   pnpm eval --ulang               # abaikan cache, panggil Jev lagi
 *
 * Hasil Jev di-cache di data/.cache/ (tidak di-commit) agar mengubah ambang
 * tidak perlu memanggil Jev ulang. Laporan Markdown ditulis ke reports/.
 */
import "dotenv/config";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  buatKlienJev,
  bangunPertanyaan,
  bangunState,
  bacaJawaban,
  normalisasi,
  prafilter,
  putuskan,
  teksPenulis,
  PengaturanKebijakanSchema,
  VARIAN_BAWAAN,
  type ResponsJev,
  type SkorJev,
  type VarianPertanyaan,
} from "@judolguard/core";
import { bacaDataset, type ContohDataset } from "./dataset.js";
import { hitungMetrik, type Prediksi } from "./metrik.js";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const args = process.argv.slice(2);
const flag = (n: string) => args.includes(`--${n}`);
const nilai = (n: string) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? args[i + 1] : undefined;
};

const VARIAN: Record<string, VarianPertanyaan> = {
  bawaan: VARIAN_BAWAAN,
  tanpa_kriteria: { ...VARIAN_BAWAAN, pakaiKriteria: false },
  dengan_tanda: { ...VARIAN_BAWAAN, sertakanTanda: true },
  inggris: { ...VARIAN_BAWAAN, bahasa: "en" },
};

const AMBANG = [0.5, 0.6, 0.7, 0.8, 0.85, 0.9, 0.95];
const KONKURENSI = Number(nilai("konkurensi") ?? 6);

async function batasKonkurensi<T, R>(items: T[], n: number, fn: (x: T, i: number) => Promise<R>): Promise<R[]> {
  const hasil: R[] = new Array(items.length);
  let berikut = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (berikut < items.length) {
        const i = berikut++;
        hasil[i] = await fn(items[i]!, i);
      }
    }),
  );
  return hasil;
}

function persen(a: number, b: number): string {
  return b === 0 ? "-" : `${((100 * a) / b).toFixed(1)}%`;
}

function laporanOffline(data: ContohDataset[]): string {
  const baris: string[] = ["# Laporan offline (tanpa Jev)", "", "Cakupan pra-filter per kelompok: berapa contoh yang punya minimal satu tanda kuat.", ""];
  baris.push("| Kelompok | Jumlah | Ada tanda kuat | Ada tanda apa pun |", "|---|---|---|---|");
  const kel = [...new Set(data.map((d) => d.kelompok))];
  for (const k of kel) {
    const xs = data.filter((d) => d.kelompok === k);
    let kuat = 0;
    let apaPun = 0;
    for (const d of xs) {
      const pf = prafilter({ teks: d.teks, penulis: teksPenulis(d.penulis) });
      if (pf.skorKuat > 0) kuat++;
      if (pf.tanda.length > 0) apaPun++;
    }
    baris.push(`| ${k} | ${xs.length} | ${kuat} (${persen(kuat, xs.length)}) | ${apaPun} (${persen(apaPun, xs.length)}) |`);
  }
  baris.push("", "Pra-filter sengaja hanya menandai. Angka ini menunjukkan kenapa keputusan tidak boleh dari kata kunci saja:");
  baris.push("komentar normal dan anti-judol juga banyak yang kena tanda.");
  return baris.join("\n");
}

async function main() {
  const data = bacaDataset(join(ROOT, "data/dataset.jsonl"));
  console.log(`Dataset: ${data.length} contoh`);

  mkdirSync(join(ROOT, "reports"), { recursive: true });
  const tanggal = new Date().toISOString().slice(0, 10);

  if (flag("offline")) {
    const lap = laporanOffline(data);
    console.log(lap);
    return;
  }

  const apiKey = process.env.OPENCODE_API_KEY;
  if (!apiKey) {
    console.error("OPENCODE_API_KEY belum ada di .env. Jalankan dengan --offline untuk cek tanpa Jev.");
    process.exit(1);
  }
  const klien = buatKlienJev({
    apiKey,
    url: process.env.JEV_BASE_URL || undefined,
    model: process.env.JEV_MODEL || undefined,
  });

  const pilihan = nilai("varian") ?? "bawaan";
  const daftarVarian = pilihan === "semua" ? Object.keys(VARIAN) : pilihan.split(",");
  const cacheDir = join(ROOT, "data/.cache");
  mkdirSync(cacheDir, { recursive: true });

  const bagianLaporan: string[] = [
    `# Evaluasi Jev — ${tanggal}`,
    "",
    `Model: \`${klien.model}\`. Dataset: ${data.length} contoh (${[...new Set(data.map((d) => d.kelompok))].join(", ")}).`,
    "",
    "Aturan hapus: `promosi_judol ≥ ambang` **dan** `membahas_judol < 0.3`. FP = pesan yang seharusnya dibiarkan tapi akan dihapus. FN = promosi judol yang tidak dihapus otomatis.",
    "",
  ];

  for (const namaVarian of daftarVarian) {
    const varian = VARIAN[namaVarian];
    if (!varian) {
      console.error(`Varian tidak dikenal: ${namaVarian}. Pilihan: ${Object.keys(VARIAN).join(", ")}, semua`);
      process.exit(1);
    }
    const pertanyaan = bangunPertanyaan(varian);
    const cachePath = join(cacheDir, `${namaVarian}-${klien.model}.json`);
    const cache: Record<string, ResponsJev> = !flag("ulang") && existsSync(cachePath) ? JSON.parse(readFileSync(cachePath, "utf8")) : {};

    let selesai = 0;
    let gagal = 0;
    const mulai = Date.now();
    const latensi: number[] = [];
    const skor = await batasKonkurensi(data, KONKURENSI, async (d): Promise<SkorJev | null> => {
      const teks = normalisasi(d.teks);
      const penulis = normalisasi(teksPenulis(d.penulis));
      const pf = prafilter({ teks, penulis });
      const pesan = { jenis: d.jenis, teks: d.teks, penulis: d.penulis, judulVideo: d.judul_video };
      const state = bangunState(pesan, teks, penulis, pf.tanda, varian);
      const kunci = createHash("sha256").update(JSON.stringify({ state, pertanyaan })).digest("hex").slice(0, 16);
      try {
        let r = cache[kunci];
        if (!r) {
          const t0 = Date.now();
          r = await klien.tanya(state, pertanyaan);
          latensi.push(Date.now() - t0);
          cache[kunci] = r;
        }
        selesai++;
        if (selesai % 20 === 0) process.stdout.write(`  ${namaVarian}: ${selesai}/${data.length}\n`);
        return bacaJawaban(r);
      } catch (e) {
        gagal++;
        console.error(`  gagal ${d.id}: ${(e as Error).message}`);
        return null;
      }
    });
    writeFileSync(cachePath, JSON.stringify(cache));

    const prediksi: Prediksi[] = data.map((d, i) => ({ contoh: d, skor: skor[i] ?? null }));
    const metrik = AMBANG.map((a) => hitungMetrik(prediksi, a, 0.3));
    const token = skor.reduce((s, x) => s + (x?.usage.input_tokens ?? 0), 0);

    bagianLaporan.push(`## Varian \`${namaVarian}\``, "");
    bagianLaporan.push(
      `Pertanyaan: bahasa ${varian.bahasa}, kriteria ${varian.pakaiKriteria ? "ya" : "tidak"}, tanda pra-filter di state ${varian.sertakanTanda ? "ya" : "tidak"}, noul nama akun ${varian.tanyaNamaAkun ? "ya" : "tidak"}.`,
      "",
      `Berhasil ${data.length - gagal}/${data.length}. Token input total ${token} (rata-rata ${Math.round(token / Math.max(1, data.length - gagal))}/pesan).` +
        (latensi.length ? ` Latensi median ${latensi.sort((a, b) => a - b)[Math.floor(latensi.length / 2)]} ms.` : " (semua dari cache)"),
      "",
      "| Ambang hapus | FP (normal+anti+berita+spam) | FN promosi | Presisi | Recall | Review (promosi ≥ 0.6 tapi tidak dihapus) |",
      "|---|---|---|---|---|---|",
    );
    for (const m of metrik) {
      bagianLaporan.push(
        `| ${m.ambang} | ${m.fp} | ${m.fn} | ${persen(m.tp, m.tp + m.fp)} | ${persen(m.tp, m.tp + m.fn)} | ${m.review} |`,
      );
    }

    // Rincian kesalahan di ambang bawaan
    const bawaan = PengaturanKebijakanSchema.parse({ mode: "auto" });
    const m09 = hitungMetrik(prediksi, bawaan.ambangHapus, bawaan.ambangMembahas);
    bagianLaporan.push("", `### Kesalahan di ambang ${bawaan.ambangHapus}`, "");
    if (m09.salah.length === 0) bagianLaporan.push("Tidak ada.");
    for (const s of m09.salah) {
      const k = s.skor;
      bagianLaporan.push(
        `- **${s.jenisSalah}** \`${s.contoh.id}\` (${s.contoh.kelompok}): "${s.contoh.teks.slice(0, 90)}" — penulis "${s.contoh.penulis.namaTampilan}"` +
          (k ? ` → promosi ${k.promosi.toFixed(2)}, membahas ${k.membahas.toFixed(2)}, kategori ${k.kategori}${k.namaAkun !== null ? `, nama akun ${k.namaAkun.toFixed(2)}` : ""}` : " → gagal"),
      );
    }

    // Distribusi keputusan per kelompok di ambang bawaan
    bagianLaporan.push("", "### Keputusan per kelompok (ambang bawaan, mode auto)", "", "| Kelompok | hapus | review | biarkan |", "|---|---|---|---|");
    const kelompok = [...new Set(data.map((d) => d.kelompok))];
    for (const kel of kelompok) {
      const hit = { hapus: 0, review: 0, biarkan: 0 };
      prediksi
        .filter((p) => p.contoh.kelompok === kel)
        .forEach((p) => {
          const kp = putuskan({ skor: p.skor, kenaBlocklist: false, penulisDiAllowlist: false, pelanggaranSebelumnya: 0, pengaturan: bawaan });
          hit[kp.aksi === "hapus_ban" ? "hapus" : kp.aksi]++;
        });
      bagianLaporan.push(`| ${kel} | ${hit.hapus} | ${hit.review} | ${hit.biarkan} |`);
    }
    bagianLaporan.push("");
    console.log(`Varian ${namaVarian}: FP ${m09.fp}, FN ${m09.fn} di ambang ${bawaan.ambangHapus}`);
  }

  const out = join(ROOT, "reports", `eval-${tanggal}.md`);
  writeFileSync(out, bagianLaporan.join("\n") + "\n");
  console.log(`Laporan: ${out}`);
}

main().catch((e) => {
  // Jangan cetak objek error mentah: bisa memuat header request.
  console.error(`Evaluasi gagal: ${(e as Error).message}`);
  process.exit(1);
});
