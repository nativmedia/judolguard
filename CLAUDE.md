# Catatan untuk agen yang bekerja di repo ini

- Bahasa UI, dokumen, dan komentar kode: Indonesia.
- Setiap perubahan wajib dicatat di `CHANGELOG.md`. Perubahan desain ditulis sebagai `docs/keputusan/NNNN-*.md`, dan pekerjaan per fase di `docs/fase-*.md`.
- `OPENCODE_API_KEY` dan rahasia lain hanya dari `.env` di server/worker/skrip. Jangan ditaruh di kode, frontend, log, atau commit.
- Semua panggilan Jev dan YouTube hanya di server atau worker. Validasi masukan/keluaran dengan zod.
- Jangan mengandalkan ingatan untuk endpoint, scope, atau biaya kuota YouTube. Cek dokumentasi resmi dan tulis sumbernya di dokumen keputusan.
- Jalankan `pnpm test` dan `pnpm typecheck` sebelum commit.
