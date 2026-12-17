# Changelog

Format: tanggal (WIB), ringkasan, tautan ke dokumen terkait.

## 2026-12-17 — cek:env memeriksa Client Secret Google di Supabase

### Diubah
- `pnpm cek:env` kini mencoba memulai login Google di Supabase (`/auth/v1/authorize?provider=google`, tanpa mengikuti pengalihan). Dulu cukup "aktif" di `/auth/v1/settings`, sehingga Client Secret yang kosong di Supabase lolos dan kreator baru melihat `Unsupported provider: missing OAuth secret` saat login. Sekarang kasus itu, Client ID yang kosong, dan Client ID yang berbeda dengan `GOOGLE_CLIENT_ID` dilaporkan GAGAL dengan petunjuknya.
- [Panduan mode sungguhan](docs/panduan-mode-sungguhan.md): arti pesan baru dan galat `missing OAuth secret` saat login. Sumber perilaku Supabase dicatat di [0008](docs/keputusan/0008-mode-sungguhan-lokal.md).

## 2026-12-16 — Persiapan mode sungguhan (channel YouTube asli)

### Ditambahkan
- `pnpm cek:env`: memeriksa `.env` sebelum mode sungguhan. Format setiap variabel, lalu koneksi ke database, Secret key Supabase, login Google di Supabase, Client ID/secret Google, dan Jev. Hanya nama variabel dan petunjuk yang dicetak, tidak pernah nilainya. `--offline` untuk cek format saja.
- `SUPABASE_DB_PASSWORD`: URI Session pooler dari Supabase boleh ditempel apa adanya dengan penanda `[YOUR-DATABASE-PASSWORD]` (dashboard saat ini) atau `[YOUR-PASSWORD]` (dashboard lama). Worker menggantinya dengan kata sandi yang sudah di-encode.
- Panduan klik demi klik untuk kreator: [panduan-mode-sungguhan.md](docs/panduan-mode-sungguhan.md).
- Dokumen: [0008 mode sungguhan di komputer kreator](docs/keputusan/0008-mode-sungguhan-lokal.md).

### Diubah
- Worker menolak `DATABASE_URL` port 6543 (Transaction pooler) dengan pesan yang menyuruh memilih Session pooler.
- Galat YouTube `accessNotConfigured` kini dikenali (kategori `api_nonaktif`): saat menghubungkan channel dan di hasil Cek video, kreator diberi tahu untuk mengaktifkan YouTube Data API v3.
- Pesan kuota habis di halaman Mulai menyebut jam reset musim panas AS (14.00 WIB).
- `.env.example` dan bagian penyiapan di [fase 2](docs/fase-2-youtube-dasbor.md): kedua migrasi, Session pooler, Redirect URL `http://localhost:3000/**`, client secret Google yang hanya tampil sekali.

### Infrastruktur
- Project Supabase "JudolGuard" (paket gratis, Singapura) dibuat dan kedua migrasi dipasang. Skemanya dicocokkan dengan database uji lokal: sepuluh sidik md5 (kolom, constraint, index, policy, grant, fungsi, trigger, RLS) identik.

## 2026-12-16 — Fitur "Cek video"

### Ditambahkan
- Halaman `/cek-video`: kreator menempelkan tautan video YouTube (biasa, Shorts, live, youtu.be) lalu JudolGuard memeriksa komentarnya.
  - Video channel sendiri: semua komentar (sampai 1.000 thread terbaru, semua balasan) dianalisis dan ditangani sesuai mode channel. Hasilnya di Riwayat aksi dengan saringan per video (`/aksi?video=…`).
  - Video channel lain: laporan saja di `/cek-video/[id]` (maks. 300 komentar terbaru), karena YouTube hanya mengizinkan pemilik channel memoderasi.
  - Batas 20 pemeriksaan per channel per 24 jam. Halaman memuat ulang sendiri selama pemeriksaan berjalan.
- Migrasi `20261216010000_cek_video.sql`: tabel `video_checks` dan `video_check_items` (RLS per kreator), fungsi `minta_periksa_video`, dan retensi 30 hari untuk keduanya.
- Worker: antrean `periksa-video` (dipicu `pg_notify` dan dijadwalkan tiap menit).
- `packages/youtube`: `daftarThreadVideo` (commentThreads.list per video); `daftarVideo` kini juga mengembalikan ID channel pemilik dan gambar video.
- Menu "Cek video" di navigasi. Menu yang aktif digulir agar terlihat di layar HP.
- Dokumen: [0007 fitur Cek video](docs/keputusan/0007-cek-video.md). Halaman privasi menyebut data video channel lain yang disimpan.

### Diubah
- Pesan kuota habis menyebut jam reset yang benar sepanjang tahun (tengah malam waktu Pasifik: 15.00 WIB, atau 14.00 WIB saat musim panas AS).
- ID video di data demo kini 11 karakter seperti ID YouTube asli.

### Tes
- 154 tes lulus dengan Postgres (baru: alur cek video di worker, fungsi SQL dan RLS cek video, klien YouTube per video, pengurai tautan video).

## 2026-12-16 — Fase 2 (bagian 2): aplikasi web, retensi data

### Ditambahkan
- `apps/web` (Next.js 16, Tailwind v4, komponen gaya shadcn/ui, mode terang/gelap, bahasa Indonesia):
  - Landing, `/masuk` (login Google lewat Supabase Auth), `/onboarding` (hubungkan channel, mode, ketegasan).
  - `/dasbor` (statistik, grafik harian dengan tampilan tabel), `/aksi` (riwayat dengan filter, Pulihkan/Hapus/Ban penulis), `/review` (Setujui/Hapus/Hapus + Ban, massal), `/pengaturan` (ambang, auto-ban, daftar kata dan penulis, hubungkan ulang, putuskan channel).
  - `/privasi` dan `/ketentuan` sesuai YouTube API Services Developer Policies III.A.
  - Route OAuth channel `/api/youtube/hubungkan` dan `/api/youtube/callback` (state di cookie httpOnly, refresh token dienkripsi).
  - Mode demo dengan data contoh bila Supabase belum diatur, atau dengan `JUDOLGUARD_DEMO=1`.
- Fungsi SQL `pesan_kuota`, `tandai_kuota_habis` (pemesanan kuota atomik, dipakai web dan worker) dan `bersihkan_data_kedaluwarsa`, hanya untuk service role.
- Worker: antrean harian `bersihkan-data` pukul 03.00 WIB.
- CI: build web dalam mode demo.
- Dokumen: [docs/fase-2-youtube-dasbor.md](docs/fase-2-youtube-dasbor.md), [0005 masa simpan data YouTube](docs/keputusan/0005-retensi-data.md), [0006 struktur aplikasi web](docs/keputusan/0006-aplikasi-web.md).

### Diubah
- Worker tidak menyimpan ulang komentar yang terbit lebih dari 28 hari lalu setelah pemindaian pertama, agar komentar yang sudah dibersihkan (dan mungkin dipulihkan kreator) tidak dianalisis lagi.
- Web dan worker membaca satu file `.env` di root repo.
- Impor relatif di `packages/*` ditulis tanpa ekstensi `.js` agar bisa dikompilasi Turbopack.
- `pnpm typecheck` ikut memeriksa web (`next typegen` + `tsc`).

### Tes
- 139 tes lulus dengan Postgres (baru: retensi data, izin fungsi SQL, komentar lama tidak dianalisis ulang, validasi masukan web).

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
