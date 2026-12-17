# Panduan: menyalakan mode sungguhan di komputer Anda

Panduan ini untuk memakai JudolGuard dengan **channel YouTube asli** (bukan data contoh), dijalankan di komputer sendiri di alamat `http://localhost:3000`. Tidak perlu mengetik perintah apa pun: cukup klik di Google Cloud dan Supabase, lalu salin beberapa nilai ke file `.env`.

Waktu yang dibutuhkan: sekitar 20 menit.

> **Jangan kirim isi `.env`, kunci, atau kata sandi ke chat, email, atau siapa pun.** Semua nilai itu hanya ditempel di file `.env` di komputer Anda.

## Yang sudah disiapkan

- Project Supabase **JudolGuard** (paket gratis, server Singapura) beserta seluruh tabel database JudolGuard.
- File `.env` di folder `JudolGuard\judolguard`, sudah berisi alamat Supabase, kunci publik, kunci enkripsi token, dan alamat aplikasi. Bagian paling atas file bertanda `ISI BAGIAN INI` berisi baris yang masih kosong.

## Bagian 1. Google Cloud: izin login dan izin YouTube

Masuk dengan akun Google Anda (boleh akun yang sama dengan pemilik channel).

1. **Buat project.** Buka <https://console.cloud.google.com/projectcreate>, isi nama `JudolGuard`, klik **Create**. Tunggu selesai, lalu pastikan nama project di bagian atas layar adalah JudolGuard.
2. **Aktifkan YouTube API.** Buka <https://console.cloud.google.com/apis/library/youtube.googleapis.com> lalu klik **Enable**.
3. **Layar persetujuan.** Buka <https://console.cloud.google.com/auth/overview> lalu klik **Get started**:
   - App name: `JudolGuard`. User support email: email Anda. **Next**.
   - Audience: pilih **External**. **Next**.
   - Contact information: email Anda. **Next**.
   - Centang persetujuan, klik **Continue**, lalu **Create**.
4. **Akun penguji.** Buka <https://console.cloud.google.com/auth/audience>. Di bagian **Test users** klik **Add users**, masukkan email Google yang memiliki channel YouTube Anda, klik **Save**. Biarkan status aplikasi "Testing".
5. **Izin yang diminta.** Buka <https://console.cloud.google.com/auth/scopes>, klik **Add or remove scopes**:
   - Centang `.../auth/userinfo.email`, `.../auth/userinfo.profile`, dan `openid`.
   - Di kotak **Manually add scopes** di bawah, tempel `https://www.googleapis.com/auth/youtube.force-ssl` lalu klik **Add to table**.
   - Klik **Update**, lalu **Save** di bawah halaman.
6. **Buat kunci login.** Buka <https://console.cloud.google.com/auth/clients/create>:
   - Application type: **Web application**. Name: `JudolGuard lokal`.
   - **Authorized JavaScript origins**: klik **Add URI**, isi `http://localhost:3000`
   - **Authorized redirect URIs**: klik **Add URI** dua kali dan isi:
     - `https://ybnqfolehyebrafefdbe.supabase.co/auth/v1/callback`
     - `http://localhost:3000/api/youtube/callback`
   - Klik **Create**.
7. Jendela berisi **Client ID** dan **Client secret** muncul. **Salin keduanya sekarang** ke `.env` (Bagian 3) atau ke catatan sementara. Google hanya menampilkan Client secret sekali. Kalau terlewat, buka client tersebut dan klik **Add secret** untuk membuat yang baru.

## Bagian 2. Supabase: aktifkan login Google dan ambil kunci server

Buka project **JudolGuard** di <https://supabase.com/dashboard/project/ybnqfolehyebrafefdbe>.

1. **Login Google.** Buka <https://supabase.com/dashboard/project/ybnqfolehyebrafefdbe/auth/providers>, klik **Google**, nyalakan **Enable Sign in with Google**, tempel **Client ID** (kolom Client IDs) dan **Client Secret** dari Bagian 1, klik **Save**.
2. **Alamat aplikasi.** Buka <https://supabase.com/dashboard/project/ybnqfolehyebrafefdbe/auth/url-configuration>:
   - **Site URL**: `http://localhost:3000`, klik **Save changes**.
   - **Redirect URLs**: klik **Add URL**, isi `http://localhost:3000/**`, klik **Save URLs**.
3. **Secret key.** Buka <https://supabase.com/dashboard/project/ybnqfolehyebrafefdbe/settings/api-keys>. Di bagian **Secret keys**, salin kunci yang diawali `sb_secret_`. Bila belum ada, klik **Add new secret key** dulu. Jangan tertukar dengan Publishable key (`sb_publishable_`).
4. **Kata sandi database.** Buka <https://supabase.com/dashboard/project/ybnqfolehyebrafefdbe/database/settings>, klik **Reset database password**, klik **Generate a password**, salin kata sandinya, lalu klik **Reset password**.
5. **Alamat database.** Klik tombol **Connect** di bagian atas, pilih kotak **Direct (Connection string)**, lalu di **Connection Method** pilih **Session pooler**. Salin alamat yang diawali `postgresql://postgres.ybnqfolehyebrafefdbe:[YOUR-DATABASE-PASSWORD]@`. Biarkan tulisan `[YOUR-DATABASE-PASSWORD]` apa adanya.

## Bagian 3. Isi file `.env`

File `.env` sudah terbuka di Notepad. Kalau sudah tertutup, buka `C:\Users\herma\Desktop\JudolGuard\judolguard\.env` dengan Notepad.

Isi baris kosong di bagian `ISI BAGIAN INI`. Tempel nilainya langsung setelah tanda `=`, tanpa spasi dan tanpa tanda kutip:

| Baris | Diisi dengan |
| --- | --- |
| `GOOGLE_CLIENT_ID=` | Client ID dari Bagian 1 langkah 7 (diakhiri `.apps.googleusercontent.com`) |
| `GOOGLE_CLIENT_SECRET=` | Client secret dari Bagian 1 langkah 7 (diawali `GOCSPX-`) |
| `SUPABASE_SERVICE_ROLE_KEY=` | Secret key dari Bagian 2 langkah 3 (diawali `sb_secret_`) |
| `DATABASE_URL=` | Alamat Session pooler dari Bagian 2 langkah 5, masih berisi `[YOUR-DATABASE-PASSWORD]` |
| `SUPABASE_DB_PASSWORD=` | Kata sandi database dari Bagian 2 langkah 4 |
| `OPENCODE_API_KEY=` | Hanya bila baris ini ada di bagian atas dan masih kosong: API key OpenCode Go Anda |

Simpan dengan **Ctrl+S**, tutup Notepad, lalu balas **"sudah"** ke Claude.

Contoh bentuknya (nilai di sini palsu):

```
GOOGLE_CLIENT_ID=123456789012-abcdefg.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-xxxxxxxxxxxxxxxx
SUPABASE_SERVICE_ROLE_KEY=sb_secret_xxxxxxxxxxxxxxxx
DATABASE_URL=postgresql://postgres.ybnqfolehyebrafefdbe:[YOUR-DATABASE-PASSWORD]@aws-1-ap-southeast-1.pooler.supabase.com:5432/postgres
SUPABASE_DB_PASSWORD=kata-sandi-dari-supabase
```

## Bagian 4. Setelah Anda membalas "sudah"

Claude akan menjalankan pemeriksa `pnpm cek:env` di komputer Anda. Pemeriksa ini hanya menampilkan nama baris dan status OK/GAGAL beserta petunjuk perbaikan, tidak pernah isinya. Bila semua OK, Claude menyalakan aplikasi dan worker lalu membuka `http://localhost:3000`.

Lalu Anda:

1. Klik **Masuk dengan Google** dan pilih akun penguji.
2. Google menampilkan **"Google hasn't verified this app"**. Ini wajar karena aplikasi masih status Testing dan milik Anda sendiri. Klik **Continue**.
3. Di halaman Mulai, klik **Hubungkan dengan Google**, pilih akun atau akun brand pemilik channel, lalu **centang semua izin**, termasuk izin mengelola YouTube.
4. Pilih mode **Uji coba (dry run)** dulu. Di mode ini JudolGuard hanya mencatat, tidak menyembunyikan komentar apa pun.
5. Buka menu **Cek video**, tempel tautan video YouTube, klik **Periksa**. Hasil muncul dalam beberapa menit:
   - Video channel Anda sendiri: hasilnya di **Riwayat aksi**, disaring per video.
   - Video channel lain: laporan saja (maksimal 300 komentar terbaru), karena hanya pemilik channel yang boleh memoderasi.

Bila hasilnya sudah sesuai, ganti mode ke **Review** atau **Otomatis** di menu **Pengaturan**.

## Hal yang perlu diketahui

- **Hubungkan ulang tiap 7 hari.** Selama aplikasi Google berstatus Testing, Google mencabut akses YouTube setelah 7 hari ([sumber](https://developers.google.com/identity/protocols/oauth2#expiration)). JudolGuard akan menampilkan "perlu dihubungkan ulang": cukup klik hubungkan lagi di Pengaturan. Batas ini hilang setelah aplikasi dipublikasikan dan lolos verifikasi Google (Fase 4).
- **Kuota YouTube 10.000 unit per hari** untuk project Google Cloud ini. Membaca 100 komentar memakai 1 unit, menyembunyikan sampai 50 komentar sekaligus memakai 50 unit. Kuota direset pukul 15.00 WIB (14.00 WIB saat musim panas AS).
- **Komputer harus menyala** dan jendela aplikasi tetap terbuka agar pemeriksaan berjalan.
- **Project Supabase gratis** dijeda bila tidak dipakai sekitar seminggu. Bila aplikasi tidak bisa login, buka dashboard Supabase dan klik **Restore project**.

## Bila pemeriksa menampilkan GAGAL

| Pesan | Yang perlu dilakukan |
| --- | --- |
| `kata sandi database salah` | Ulangi Bagian 2 langkah 4, isi ulang `SUPABASE_DB_PASSWORD`. |
| `server database tidak terjangkau` | Pastikan `DATABASE_URL` disalin dari **Session pooler**, bukan Direct connection. |
| `Secret key Supabase ... ditolak` | Salin ulang Secret key (`sb_secret_`), bukan Publishable key. |
| `Login Google di Supabase: belum aktif` | Ulangi Bagian 2 langkah 1 dan pastikan sudah klik **Save**. |
| `Login Google di Supabase: Client Secret belum diisi di Supabase` | Buka `.env`, salin nilai sesudah `GOOGLE_CLIENT_SECRET=`, tempel di kolom **Client Secret (for OAuth)** pada provider Google di Supabase, klik **Save**. |
| `Login Google di Supabase: Client ID di Supabase berbeda` | Samakan kolom **Client IDs** di provider Google Supabase dengan `GOOGLE_CLIENT_ID` di `.env`, klik **Save**. |
| `Client ID & secret Google: ditolak` | Salin ulang Client ID, dan buat secret baru dengan **Add secret** bila perlu. |
| `OPENCODE_API_KEY ditolak` | Salin ulang API key OpenCode Go. |

Saat login:

- **`Unsupported provider: missing OAuth secret`** di browser: Client Secret belum tersimpan di Supabase. Lakukan langkah di baris `Client Secret belum diisi di Supabase` pada tabel di atas.

Saat menghubungkan channel:

- **"YouTube Data API v3 belum diaktifkan"**: ulangi Bagian 1 langkah 2.
- **"Error 400: redirect_uri_mismatch"** di layar Google: periksa kedua alamat di Bagian 1 langkah 6, harus sama persis.
- **"Error 403: access_denied"** di layar Google: akun yang dipakai belum ditambahkan sebagai Test user (Bagian 1 langkah 4).
