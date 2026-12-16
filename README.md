# JudolGuard

Aplikasi web (SaaS) yang otomatis menghapus komentar spam judi online (judol) di YouTube, baik komentar video maupun live chat, untuk banyak kreator.

Deteksi memakai **Jev** (model keputusan System One dari TypeSafe) lewat OpenCode Go. Kebijakan, yaitu kapan menghapus, kapan masuk review, dan kapan dibiarkan, ada di kode dan bisa diatur per kreator.

> Status: **Fase 1 (deteksi)**. Integrasi YouTube, dashboard, dan live chat menyusul di Fase 2 sampai 4. Rencana lengkap ada di [docs/ARSITEKTUR.md](docs/ARSITEKTUR.md).

## Struktur

```
packages/core      normalisasi, pra-filter, klien Jev, kebijakan (fungsi murni + zod)
data/dataset.jsonl 121 contoh berlabel bahasa Indonesia sehari-hari
scripts/eval       skrip evaluasi Jev (FP/FN di beberapa ambang)
docs/              arsitektur, catatan per fase, keputusan desain
```

## Menjalankan

Butuh Node 22+ dan pnpm 10.

```bash
pnpm install
pnpm test              # unit test (tanpa jaringan, Jev di-mock)
pnpm typecheck
pnpm eval:offline      # cek dataset + cakupan pra-filter, tanpa Jev
```

Evaluasi dengan Jev sungguhan:

```bash
cp .env.example .env   # isi OPENCODE_API_KEY
pnpm eval              # varian pertanyaan bawaan
pnpm eval --varian semua   # bandingkan: bawaan, tanpa_kriteria, dengan_tanda, inggris
```

Laporan Markdown ditulis ke `reports/eval-<tanggal>.md`. Jawaban Jev di-cache di `data/.cache/`, jadi menjalankan ulang tidak memanggil Jev lagi kecuali dengan `--ulang`.

## Keamanan

- `OPENCODE_API_KEY` hanya dibaca dari `.env` di server, worker, atau skrip. Kunci ini tidak pernah ditaruh di kode, frontend, log, atau commit. `.env` sudah masuk `.gitignore`.
- Pesan error klien Jev tidak pernah memuat header atau kunci (ada test-nya).

## Dokumentasi perubahan

Setiap perubahan dicatat di [CHANGELOG.md](CHANGELOG.md). Penjelasan yang lebih panjang ada di `docs/`:
- `docs/fase-*.md`: apa yang dibangun di tiap fase, cara mengujinya, dan yang perlu disiapkan.
- `docs/keputusan/NNNN-*.md`: keputusan desain beserta alasannya.
