# Fase 2 — Komentar video YouTube dan dasbor

Fase ini menyambungkan deteksi dari Fase 1 ke YouTube sungguhan: kreator masuk dengan Google, menghubungkan channel, lalu worker memindai komentar video, menganalisisnya dengan Jev, dan menyembunyikan promosi judol. Semua tindakan bisa dilihat dan dipulihkan dari web.

Live chat dan auto-ban di live menyusul di Fase 3. Halaman admin dan dasbor kuota menyusul di Fase 4.

## Yang dibangun

| Bagian | Isi |
|---|---|
| `supabase/migrations` | Skema, RLS per kreator, view `statistik_harian`, fungsi `ajukan_aksi`, `pesan_kuota`, `tandai_kuota_habis`, `bersihkan_data_kedaluwarsa`, `minta_periksa_video` |
| `packages/youtube` | Klien YouTube Data API v3, OAuth, enkripsi refresh token, pencatat kuota |
| `packages/db` | Tipe baris, label, konversi pengaturan ke kebijakan |
| `apps/worker` | pg-boss: pindai komentar tiap 2 menit, analisis tertunda, eksekusi aksi, cek video atas permintaan, pembersihan data harian |
| `apps/web` | Next.js 16: landing, login, onboarding, dasbor, riwayat aksi, review, cek video, pengaturan, privasi, ketentuan |

Keputusan desain fase ini: [0002](keputusan/0002-hubungkan-channel-oauth-terpisah.md), [0003](keputusan/0003-pencatat-kuota-dan-prioritas.md), [0004](keputusan/0004-pemindaian-komentar.md), [0005](keputusan/0005-retensi-data.md), [0006](keputusan/0006-aplikasi-web.md), [0007](keputusan/0007-cek-video.md).

## Halaman web

| Jalur | Isi |
|---|---|
| `/` | Landing: cara kerja, fitur, FAQ |
| `/masuk` | Tombol "Masuk dengan Google", persetujuan Ketentuan, Privasi, dan Ketentuan Layanan YouTube |
| `/onboarding` | 1. Hubungkan channel (izin dijelaskan). 2. Pilih mode: otomatis, review dulu, atau uji coba. 3. Ketegasan: Sangat hati-hati (0,95/0,70), Seimbang (0,90/0,60), Tegas (0,85/0,50) |
| `/dasbor` | Statistik hari ini dan 30 hari, grafik harian (dengan tampilan tabel), 5 tindakan terakhir |
| `/aksi` | Riwayat tindakan dengan filter (Semua, Disembunyikan, Uji coba, Dipulihkan, Gagal, Dibiarkan). Tombol Pulihkan, Hapus, Ban penulis |
| `/review` | Antrean komentar yang belum pasti. Setujui, Hapus, Hapus + Ban, satuan atau massal |
| `/cek-video` | Tempel tautan video YouTube. Video channel sendiri: semua komentar diperiksa dan ditangani sesuai mode, hasilnya di `/aksi?video=…`. Video channel lain: laporan saja di `/cek-video/[id]` (maks. 300 komentar terbaru). Batas 20 pemeriksaan per hari ([keputusan 0007](keputusan/0007-cek-video.md)) |
| `/pengaturan` | Mode, ambang, ambang "membahas", auto-ban, daftar kata (Blokir, Aman, Tandai), daftar penulis (blokir/izinkan), hubungkan ulang, putuskan channel |
| `/privasi`, `/ketentuan` | Isi yang diwajibkan YouTube API Services Developer Policies |

Arti tombol (sesuai [keputusan 0001](keputusan/0001-status-hapus-komentar.md)):
- **Hapus** menyembunyikan komentar (`heldForReview`). Kreator bisa memulihkannya.
- **Hapus + Ban** dan **Ban penulis** menolak komentar secara permanen (`rejected` + `banAuthor`). Tidak bisa dipulihkan, dan ada dialog konfirmasi.
- **Pulihkan** mengembalikan komentar yang disembunyikan menjadi tampil.
- Aksi manual dari web selalu dijalankan, juga dalam mode uji coba. Mode hanya mengatur keputusan otomatis.

## Melihat demo tanpa Supabase

```bash
pnpm install
pnpm dev:web     # buka http://localhost:3000
```

Tanpa `NEXT_PUBLIC_SUPABASE_URL`, web berjalan dalam **mode demo**: data contoh channel "Kopi Senja Kitchen", tanpa login, dan tombol aksi hanya menampilkan "Mode demo: perubahan tidak disimpan." Mode demo bisa dipaksa dengan `JUDOLGUARD_DEMO=1`, dan tidak pernah aktif sendiri di production.

## Hasil uji

- `pnpm test` dengan Postgres (`TEST_DATABASE_URL`): 173 tes lulus (setelah pemeriksa `cek:env` dan cek Client Secret di Supabase). Tanpa Postgres: 150 lulus, 23 dilewati (RLS dan repo worker).
- `pnpm cek:env` dijalankan dengan nilai palsu: database uji lokal tersambung, Google menjawab `invalid_client` untuk client palsu, Jev menjawab 401 untuk kunci palsu, dan tidak ada nilai rahasia yang tercetak.
- `pnpm typecheck`: lulus (termasuk `next typegen` untuk web).
- `pnpm build:web` dalam mode demo: lulus, semua halaman terkompilasi. Langkah ini juga ada di CI.
- Worker dijalankan sebentar terhadap database kosong: empat jadwal pg-boss terdaftar (`jadwal-komentar`, `analisis-tertunda`, `eksekusi-aksi`, `bersihkan-data`). Jadwal kelima, `periksa-video`, ditambahkan bersama fitur Cek video.
- Tampilan dicek dengan Playwright di 1280 px dan 390 px (terang dan gelap): tidak ada galat konsol, tidak ada geser horizontal di HP.
- YouTube dan Jev selalu di-mock di tes. Belum ada uji dengan channel sungguhan.

## Yang perlu disiapkan untuk mencoba dengan channel sungguhan

Panduan klik demi klik untuk kreator (tanpa terminal): [panduan-mode-sungguhan.md](panduan-mode-sungguhan.md). Ringkasan teknisnya di bawah. Keputusan konfigurasi: [0008](keputusan/0008-mode-sungguhan-lokal.md).

Semua nilai rahasia diisi di `.env` di root repo (salin dari `.env.example`). Web, worker, dan skrip membaca file yang sama. Jangan kirim isinya ke siapa pun. Setelah diisi, jalankan `pnpm cek:env`: format setiap variabel dan koneksi ke database, Supabase, Google, dan Jev diperiksa, dan yang dicetak hanya nama variabel serta petunjuk (`--offline` untuk cek format saja).

### 1. Supabase
1. Buat project. Simpan URL, Publishable key, Secret key (`sb_secret_...`), dan kata sandi database.
2. Jalankan kedua migrasi berurutan di SQL Editor (atau `supabase db push`): `20261216000000_awal.sql`, lalu `20261216010000_cek_video.sql`.
3. Authentication > Sign In / Providers > Google: aktifkan, isi Client ID dan Client Secret dari langkah 2.
4. Authentication > URL Configuration: Site URL = `APP_URL`, dan tambahkan `<APP_URL>/**` ke Redirect URLs (untuk lokal: `http://localhost:3000/**`; mencakup `/auth/callback?lanjut=…`).
5. `DATABASE_URL` untuk worker: Connect > **Session pooler** (port 5432). Koneksi langsung `db.<ref>.supabase.co` hanya IPv6 sehingga gagal di kebanyakan jaringan rumahan, dan Transaction pooler (6543) tidak mendukung LISTEN dan pg-boss. URI boleh ditempel apa adanya dengan penanda `[YOUR-DATABASE-PASSWORD]` (dashboard lama: `[YOUR-PASSWORD]`) bila `SUPABASE_DB_PASSWORD` diisi.

### 2. Google Cloud
1. Buat project, aktifkan **YouTube Data API v3**. Bila lupa, YouTube menjawab `accessNotConfigured` dan JudolGuard menampilkan petunjuk mengaktifkannya.
2. Google Auth Platform:
   - **Branding**: nama aplikasi dan email dukungan. Homepage `APP_URL`, kebijakan privasi `<APP_URL>/privasi`, ketentuan `<APP_URL>/ketentuan`, dan domain terotorisasi baru wajib saat aplikasi diajukan verifikasi.
   - **Audience**: External. Selama status "Testing", tambahkan akun Google penguji.
   - **Data Access**: `openid`, `userinfo.email`, `userinfo.profile`, dan `https://www.googleapis.com/auth/youtube.force-ssl`.
   - **Clients**: buat OAuth client tipe Web application.
     - Authorized JavaScript origins: `APP_URL` (dan `http://localhost:3000`).
     - Authorized redirect URIs: `https://<ref-project>.supabase.co/auth/v1/callback` dan `<APP_URL>/api/youtube/callback` (dan `http://localhost:3000/api/youtube/callback`).
   - Client secret hanya ditampilkan sekali saat dibuat ([sumber](https://support.google.com/cloud/answer/15549257)). Bila hilang, tambahkan secret baru di halaman client.
3. Penting selama status "Testing": Google memberi refresh token yang **kedaluwarsa dalam 7 hari** bila scope-nya lebih dari nama, email, dan profil ([sumber](https://developers.google.com/identity/protocols/oauth2#expiration)). JudolGuard akan menandai channel "perlu dihubungkan ulang". Untuk pemakaian sungguhan, aplikasi harus dipublikasikan dan lolos verifikasi scope sensitif (Fase 4).

### 3. `.env`
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (Publishable key), `SUPABASE_SERVICE_ROLE_KEY` (Secret key)
- `DATABASE_URL` (Session pooler) dan `SUPABASE_DB_PASSWORD`
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
- `TOKEN_ENC_KEY`: buat dengan `openssl rand -base64 32`. Harus sama di web dan worker.
- `APP_URL`, `KONTAK_EMAIL` (alamat kontak di halaman privasi dan ketentuan)
- `OPENCODE_API_KEY` (worker)
- `JUDOLGUARD_DEMO` dikosongkan.

### 4. Menjalankan
```bash
pnpm cek:env       # periksa .env (hanya nama variabel dan status yang dicetak)
pnpm dev:web       # web di http://localhost:3000
pnpm dev:worker    # worker (butuh DATABASE_URL session mode)
```

Untuk production: web di Vercel (atau host Node lain), worker di host yang selalu menyala (Railway, Fly, VPS) dengan koneksi Postgres session mode. Panduan deploy lengkap ada di Fase 4.

## Batasan yang diketahui

- Metadata channel (nama, handle, foto) hanya diperbarui saat channel dihubungkan ulang. Kebijakan YouTube meminta data disegarkan atau dihapus paling lama 30 hari. Penyegaran otomatis dijadwalkan di Fase 4 ([keputusan 0005](keputusan/0005-retensi-data.md)).
- Kuota bawaan 10.000 unit/hari per project Google Cloud cukup untuk beberapa channel saja. Pengajuan kenaikan kuota dibahas di Fase 4.
- Evaluasi Jev sungguhan (`pnpm eval`) belum dijalankan. Ambang bawaan 0,90 belum diukur pada data asli, jadi kreator baru tetap mulai di mode uji coba.
- Halaman privasi dan ketentuan adalah draf yang memenuhi daftar syarat YouTube. Tinjau dengan penasihat hukum sebelum rilis publik.
