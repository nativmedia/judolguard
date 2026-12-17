# 0008 — Mode sungguhan di komputer kreator

Status: **diterapkan** 2026-12-16 (Fase 2, atas permintaan kreator: "mode realnya di pengecekan koment judol").

## Konteks

Sampai keputusan ini, aplikasi hanya pernah berjalan dalam mode demo. Kreator ingin memeriksa komentar video YouTube sungguhan dari komputernya sendiri (Windows, jaringan rumahan) sebelum ada hosting production (Fase 4). Kreator bukan programmer, jadi penyiapan harus berupa klik di dashboard dan menempel nilai ke `.env`, dengan pemeriksaan otomatis yang menunjukkan bagian yang salah tanpa memperlihatkan rahasianya.

## Fakta yang dicek (16 Des 2026)

- Supabase, koneksi Postgres (https://supabase.com/docs/guides/database/connecting-to-postgres): koneksi langsung `db.<ref>.supabase.co:5432` hanya lewat IPv6 kecuali membeli add-on IPv4. **Session pooler** (Supavisor, port 5432, pengguna `postgres.<ref>`) mendukung IPv4 dan sesi penuh. **Transaction pooler** (port 6543) tidak mendukung fitur yang bergantung sesi, termasuk LISTEN/NOTIFY yang dipakai worker dan pg-boss.
- Supabase, kunci API (https://supabase.com/docs/guides/api/api-keys): Publishable key (`sb_publishable_…`) menggantikan anon key untuk browser, Secret key (`sb_secret_…`) menggantikan service_role untuk server. Kunci baru bukan JWT, jadi dikirim lewat header `apikey`.
- Supabase, Redirect URLs (https://supabase.com/docs/guides/auth/redirect-urls): pola `**` didukung, sehingga `http://localhost:3000/**` mencakup `/auth/callback?lanjut=…`.
- Supabase, login Google (https://supabase.com/docs/guides/auth/social-login/auth-google): client OAuth tipe Web application, redirect URI `https://<ref>.supabase.co/auth/v1/callback`, halaman Google Auth Platform Audience, Data Access, Branding, dan Clients.
- Google, client secret (https://support.google.com/cloud/answer/15549257): secret client OAuth baru hanya ditampilkan sekali saat dibuat. Secret tambahan bisa dibuat di halaman client.
- Google, masa berlaku refresh token (https://developers.google.com/identity/protocols/oauth2#expiration): aplikasi External berstatus Testing dengan scope di luar profil mendapat refresh token yang kedaluwarsa dalam 7 hari.
- YouTube, galat global (https://developers.google.com/youtube/v3/docs/core_errors): `accessNotConfigured` (403) berarti API belum diaktifkan di project, atau project diblokir atau ditandai untuk dihapus.

## Keputusan

1. **Project Supabase terkelola, paket gratis, region Singapura** (`ap-southeast-1`), terpisah dari project lain milik kreator. Skema dipasang dari kedua migrasi repo apa adanya, lalu dibandingkan dengan database uji lokal lewat sidik md5 atas kolom, constraint, index, policy, grant tabel dan kolom, fungsi, hak eksekusi, trigger, dan status RLS. Kesepuluh sidik sama.
2. **Worker memakai Session pooler.** `DATABASE_URL` yang memakai port 6543 ditolak saat start dengan pesan yang menyuruh memilih Session pooler.
3. **Kata sandi database di baris terpisah.** URI dari tombol Connect memuat penanda kata sandi: `[YOUR-DATABASE-PASSWORD]` di dashboard saat ini (dicek di dashboard 16 Des 2026), `[YOUR-PASSWORD]` di versi sebelumnya. Keduanya dikenali. Kreator cukup menempel URI apa adanya dan mengisi `SUPABASE_DB_PASSWORD`. Worker mengganti penanda itu dengan kata sandi yang sudah di-encode (`encodeURIComponent`), sehingga karakter seperti `#`, `/`, atau `@` tidak merusak URI. Bila penanda masih ada dan kata sandi kosong, worker berhenti dengan pesan yang hanya menyebut nama variabel.
4. **Pemeriksa `pnpm cek:env`** (`apps/worker/src/cek-env.ts`):
   - Tahap format: setiap variabel wajib terisi, URL valid, Publishable dan Secret key tidak tertukar (termasuk membaca `role` di JWT lama tanpa mencetaknya), Client ID diakhiri `.apps.googleusercontent.com`, `TOKEN_ENC_KEY` 32 byte, mode demo mati, `KONTAK_EMAIL` sebagai peringatan saja.
   - Tahap koneksi (bisa dilewati dengan `--offline`):
     - Database: tersambung dan tabel `video_checks` ada.
     - Secret key: `GET /rest/v1/plans`. Tabel ini hanya bisa dibaca service_role tanpa sesi login, jadi Publishable key yang tertukar langsung ketahuan.
     - Login Google di Supabase: `GET /auth/v1/settings`, `external.google`. Lalu `GET /auth/v1/authorize?provider=google` tanpa mengikuti pengalihan: 302 ke `accounts.google.com` berarti provider lengkap, dan `client_id` di alamat tujuan dibandingkan dengan `GOOGLE_CLIENT_ID`. Tambahan 17 Des 2026: `/settings` tetap melaporkan Google aktif walaupun Client Secret di Supabase kosong, dan kreator baru melihat `Unsupported provider: missing OAuth secret` saat login. Supabase memeriksa Client ID dan secret saat login dimulai, bukan saat disimpan. Sumber: `ValidateOAuth` di [supabase/auth internal/conf/configuration.go](https://github.com/supabase/auth/blob/master/internal/conf/configuration.go) dan pesan `Unsupported provider: %+v` di [internal/api/external.go](https://github.com/supabase/auth/blob/master/internal/api/external.go).
     - Client Google: tukar refresh token palsu ke `https://oauth2.googleapis.com/token`. `invalid_grant` berarti Client ID dan secret dikenali, `invalid_client` berarti salah. Tidak ada akun yang tersentuh. Bentuk jawaban `invalid_client` dicek langsung ke Google dengan client palsu.
     - Jev: satu analisis komentar netral.
   - Laporan hanya memuat nama variabel, status, petunjuk, dan alamat redirect yang harus didaftarkan (bukan rahasia). Pesan galat dari server luar dan dari driver Postgres tidak diteruskan apa adanya, karena bisa memuat potongan kunci atau connection string. Tes memastikan nilai rahasia tidak muncul di laporan, juga saat server tiruan menggemakannya.
5. **`accessNotConfigured`** dipetakan ke kategori baru `api_nonaktif` dengan pesan untuk mengaktifkan YouTube Data API v3. Pesan ini muncul saat menghubungkan channel (`/onboarding?galat=api_nonaktif`) dan di hasil Cek video. Galat ini tidak diulang dan tidak mengubah status channel, karena masalahnya ada di project Google Cloud, bukan di channel.
6. **Panduan untuk kreator** di `docs/panduan-mode-sungguhan.md`: klik demi klik di Google Cloud dan Supabase, tabel baris `.env` yang diisi, dan arti setiap pesan GAGAL. Nilai yang bukan rahasia (ID project, alamat redirect) ditulis lengkap agar bisa disalin.

## Konsekuensi

- Mode sungguhan hanya berjalan selama komputer kreator menyala dan web serta worker berjalan. Hosting permanen tetap di Fase 4.
- Selama aplikasi Google berstatus Testing, channel harus dihubungkan ulang tiap 7 hari, dan hanya akun yang terdaftar sebagai Test user yang bisa login.
- Project Supabase gratis dijeda bila lama tidak dipakai. Data tetap ada dan project bisa dipulihkan dari dashboard.
- Bila suatu saat Supabase mengubah format URI pooler, pemeriksa dan worker tetap menerima URI apa pun selama skemanya `postgres(ql)://` dan portnya bukan 6543.
