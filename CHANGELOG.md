# Changelog

Format: tanggal (WIB), ringkasan, tautan ke dokumen terkait.

## 2026-12-16 — Fase 2 (bagian 1): database, paket YouTube, worker

### Ditambahkan
- `supabase/migrations/20261216000000_awal.sql`: skema lengkap (profil, channel, rahasia channel, pengaturan, aturan kata/penulis, video, thread, pesan, keputusan, log keputusan, pelanggaran penulis, kuota harian, ledger kuota, pemakaian Jev, log error), view `statistik_harian`, fungsi `ajukan_aksi` (Setujui/Hapus/Hapus+Ban/Pulihkan/Ban dari web), dan RLS per kreator.
- `packages/db`: tipe baris, label bahasa Indonesia, konversi pengaturan ke kebijakan, dan tes RLS terhadap Postgres sungguhan.
- `packages/youtube`: klien YouTube Data API v3 (zod untuk respons, retry, refresh token sekali saat 401), OAuth (URL otorisasi, tukar kode, segarkan, cabut), enkripsi refresh token AES-256-GCM, pemetaan galat YouTube ke kategori, dan pencatat kuota berprioritas.
- `apps/worker`: pg-boss, pemindaian komentar + balasan, analisis (Jev) dengan konkurensi terbatas, eksekusi aksi moderasi 50 ID per panggilan, auto-ban, penanganan token dicabut/izin hilang/kuota habis, logger yang menyamarkan rahasia.
- `packages/core/analisis.ts`: blocklist/allowlist penulis dan saklar aturan bawaan.
- CI: layanan Postgres 16 untuk tes integrasi (`TEST_DATABASE_URL`).
- Dokumen keputusan: [0002 koneksi channel lewat OAuth terpisah](docs/keputusan/0002-hubungkan-channel-oauth-terpisah.md), [0003 pencatat kuota dan prioritas](docs/keputusan/0003-pencatat-kuota-dan-prioritas.md), [0004 strategi pemindaian komentar](docs/keputusan/0004-pemindaian-komentar.md).

### Tes
- 130 tes lulus (17 di antaranya butuh Postgres: RLS dan repo worker).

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
