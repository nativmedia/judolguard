# JudolGuard

Aplikasi web (SaaS) yang otomatis menghapus komentar spam judi online (judol) di YouTube, baik komentar video maupun live chat, untuk banyak kreator.

Deteksi memakai **Jev** (model keputusan System One dari TypeSafe) lewat OpenCode Go. Kebijakan, yaitu kapan menghapus, kapan masuk review, dan kapan dibiarkan, ada di kode dan bisa diatur per kreator.

> Status: **Fase 2 selesai** (deteksi, komentar video, dasbor, review, mode uji coba). Live chat menyusul di Fase 3, admin dan panduan deploy di Fase 4. Rencana lengkap ada di [docs/ARSITEKTUR.md](docs/ARSITEKTUR.md).

## Struktur

```
apps/web           Next.js 16: landing, login Google, onboarding, dasbor, riwayat aksi, review, pengaturan
apps/worker        Node + pg-boss: pindai komentar, analisis Jev, eksekusi moderasi, pembersihan data
packages/core      normalisasi, pra-filter, klien Jev, kebijakan (fungsi murni + zod)
packages/youtube   klien YouTube Data API v3, OAuth, enkripsi token, pencatat kuota
packages/db        tipe baris dan konversi pengaturan
supabase/          migrasi SQL (skema, RLS, fungsi)
data/dataset.jsonl 121 contoh berlabel bahasa Indonesia sehari-hari
scripts/eval       skrip evaluasi Jev (FP/FN di beberapa ambang)
docs/              arsitektur, catatan per fase, keputusan desain
```

## Menjalankan

Butuh Node 22+ dan pnpm 10.

```bash
pnpm install
pnpm test              # unit test (YouTube dan Jev di-mock)
pnpm typecheck
pnpm eval:offline      # cek dataset + cakupan pra-filter, tanpa Jev
pnpm dev:web           # web di http://localhost:3000
```

Selama `NEXT_PUBLIC_SUPABASE_URL` belum diisi, web berjalan dalam **mode demo** dengan data contoh, jadi tampilan bisa dicek tanpa Supabase dan Google. Untuk channel sungguhan, ikuti langkah persiapan di [docs/fase-2-youtube-dasbor.md](docs/fase-2-youtube-dasbor.md), lalu jalankan juga `pnpm dev:worker`.

Tes integrasi (RLS, fungsi SQL, repo worker) butuh Postgres 16 kosong:

```bash
TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres pnpm test
```

Evaluasi dengan Jev sungguhan:

```bash
cp .env.example .env   # isi OPENCODE_API_KEY
pnpm eval              # varian pertanyaan bawaan
pnpm eval --varian semua   # bandingkan: bawaan, tanpa_kriteria, dengan_tanda, inggris
```

Laporan Markdown ditulis ke `reports/eval-<tanggal>.md`. Jawaban Jev di-cache di `data/.cache/`, jadi menjalankan ulang tidak memanggil Jev lagi kecuali dengan `--ulang`.

## Keamanan

- `OPENCODE_API_KEY` dan rahasia lain hanya dibaca dari `.env` di server, worker, atau skrip. Kunci tidak pernah ditaruh di kode, frontend, log, atau commit. `.env` sudah masuk `.gitignore`.
- Semua panggilan Jev dan YouTube terjadi di server atau worker. Browser hanya bicara dengan Supabase (dibatasi RLS) dan server action.
- Refresh token YouTube dienkripsi AES-256-GCM (`TOKEN_ENC_KEY`) dan disimpan di tabel yang tidak bisa dibaca pengguna.
- Data YouTube disimpan paling lama 30 hari, dan dihapus 7 hari setelah akses dicabut ([keputusan 0005](docs/keputusan/0005-retensi-data.md)).
- Pesan error klien Jev dan log worker tidak pernah memuat header, token, atau kunci (ada tesnya).

## Dokumentasi perubahan

Setiap perubahan dicatat di [CHANGELOG.md](CHANGELOG.md). Penjelasan yang lebih panjang ada di `docs/`:
- `docs/fase-*.md`: apa yang dibangun di tiap fase, cara mengujinya, dan yang perlu disiapkan.
- `docs/keputusan/NNNN-*.md`: keputusan desain beserta alasannya.
