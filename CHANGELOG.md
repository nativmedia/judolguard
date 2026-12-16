# Changelog

Format: tanggal (WIB), ringkasan, tautan ke dokumen terkait.

## 2026-12-16 — Keputusan status hapus komentar

### Diubah
- [docs/keputusan/0001](docs/keputusan/0001-status-hapus-komentar.md) diputuskan: hapus komentar video memakai `heldForReview` agar bisa dipulihkan. `rejected` hanya untuk Ban dan auto-ban.
- [docs/ARSITEKTUR.md](docs/ARSITEKTUR.md): kolom `channel_settings.aksi_komentar` dihapus dari rencana skema.

## 2026-12-16 — Fase 1: deteksi

### Ditambahkan
- Monorepo pnpm + TypeScript + vitest.
- `packages/core`:
  - `normalize.ts`: normalisasi huruf fancy (bold/script/fullwidth/bulat/kotak/regional indicator), homoglyph Kiril/Yunani/small caps, angka/simbol pengganti huruf, huruf yang dipisah spasi/titik/emoji, karakter tak terlihat, dan diakritik. Teks asli tetap disimpan.
  - `prefilter.ts`: aturan bawaan dan aturan per kreator (prafilter, blocklist, allowlist; persis, mengandung, regex; teks atau nama penulis). Hanya menandai, kecuali blocklist kreator.
  - `jev.ts`: klien OpenCode Go → Jev dengan validasi zod, timeout, dan retry 429/5xx.
  - `klasifikasi.ts`: state dan pertanyaan Jev (`promosi_judol`, `membahas_judol`, `kategori`, `nama_akun_promosi`).
  - `kebijakan.ts`: ambang hapus/review, mode auto/review/dry_run, auto-ban setelah N pelanggaran.
  - `analisis.ts`: pipeline normalisasi → pra-filter → Jev → kebijakan.
- `data/dataset.jsonl`: 121 contoh berlabel.
- `scripts/eval`: evaluasi FP/FN per ambang dan per varian pertanyaan, plus mode offline.
- Unit test: 64 test, dan CI GitHub Actions (typecheck, test, eval offline).
- Dokumen: [docs/ARSITEKTUR.md](docs/ARSITEKTUR.md), [docs/fase-1-deteksi.md](docs/fase-1-deteksi.md), [docs/keputusan/0001-status-hapus-komentar.md](docs/keputusan/0001-status-hapus-komentar.md).
