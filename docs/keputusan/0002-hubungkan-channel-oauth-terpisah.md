# 0002 — Menghubungkan channel YouTube lewat OAuth terpisah dari login

Status: **diterapkan** 2026-12-16 (Fase 2).

## Konteks

Login ke JudolGuard memakai Supabase Auth dengan Google. Worker butuh akses YouTube atas nama kreator walau kreator sedang tidak membuka aplikasi, jadi kita perlu **refresh token** dengan scope `https://www.googleapis.com/auth/youtube.force-ssl` (scope ini juga yang diminta `comments.setModerationStatus`).

Fakta dari dokumentasi resmi Google (dibaca 2026-12-16):
- Refresh token hanya diberikan bila `access_type=offline`. `prompt=consent` memaksa layar persetujuan sehingga refresh token baru selalu diterbitkan. `prompt` berisi daftar nilai yang dipisah spasi (`select_account consent`).
- `include_granted_scopes=true` untuk otorisasi bertahap, dan `state` untuk mencegah CSRF.
- Dengan izin granular, pengguna bisa tidak mencentang sebagian scope. Aplikasi wajib memeriksa scope yang benar-benar diberikan di respons token.
- Menyegarkan token: `grant_type=refresh_token` ke `https://oauth2.googleapis.com/token`. Galat `invalid_grant` berarti token kedaluwarsa atau dicabut, dan pengguna harus menyetujui ulang.
- Mencabut token: `POST https://oauth2.googleapis.com/revoke` dengan token di body form.

Sumber:
- https://developers.google.com/identity/protocols/oauth2/web-server
- https://developers.google.com/youtube/v3/docs/comments/setModerationStatus (bagian Authorization)
- https://developers.google.com/youtube/v3/docs/channels/list (`mine=true`)

## Keputusan

1. **Login dan koneksi channel dipisah.** Login Supabase hanya meminta `openid email profile`. Tombol "Hubungkan channel" menjalankan alur OAuth sendiri (`/api/youtube/hubungkan` → Google → `/api/youtube/callback`) dengan `access_type=offline`, `prompt=select_account consent`, `include_granted_scopes=true`, dan `state` acak di cookie httpOnly.
   - Alasan: refresh token dari Supabase Auth tidak disimpan oleh Supabase untuk dipakai worker, dan satu akun Google bisa mengelola beberapa channel (akun brand). Dengan `select_account`, kreator bisa memilih akun brand yang memiliki channel.
2. **Scope wajib diperiksa.** Bila respons token tidak memuat `youtube.force-ssl`, atau tidak ada refresh token, koneksi ditolak dengan pesan yang menjelaskan apa yang harus dicentang.
3. **Refresh token dienkripsi** AES-256-GCM (`packages/youtube/src/enkripsi.ts`) dengan kunci `TOKEN_ENC_KEY` (32 byte, base64). Format `v1:iv:tag:ciphertext`. AAD = `judolguard:channel_secrets:<channel_id>`, jadi ciphertext yang dipindah ke baris channel lain gagal didekripsi. Tabel `channel_secrets` tidak punya grant maupun policy untuk `anon`/`authenticated`, hanya service role.
4. **Token dicabut.** `invalid_grant` saat menyegarkan → channel diberi status `revoked` dengan pesan untuk kreator, worker berhenti memindai channel itu, dan dasbor menampilkan tombol "Hubungkan ulang". 403 `forbidden`/`insufficientPermissions` → status `no_permission`.
5. **Satu channel, satu pemilik.** Bila channel YouTube sudah terhubung ke akun JudolGuard lain, koneksi ditolak. Memutus koneksi mencabut token di Google lalu menghapus baris channel beserta datanya (cascade).

## Akibat

- Pengaturan Google Cloud butuh dua redirect URI: callback Supabase Auth (`https://<project>.supabase.co/auth/v1/callback`) dan callback koneksi channel (`<APP_URL>/api/youtube/callback`).
- `TOKEN_ENC_KEY` harus sama di web dan worker. Mengganti kunci membuat semua channel harus dihubungkan ulang (rotasi kunci bisa ditambah nanti lewat prefiks versi `v1:`).
