# 0005 — Masa simpan data YouTube

Status: **diterapkan** 2026-12-16 (Fase 2). Penyegaran metadata channel menyusul di Fase 4.

## Konteks

YouTube API Services Developer Policies (dibaca 2026-12-16, https://developers.google.com/youtube/terms/developer-policies):
- **III.A.1**: aplikasi menautkan Ketentuan Layanan YouTube (https://www.youtube.com/t/terms) dan menyatakan bahwa pengguna terikat padanya.
- **III.A.2**: kebijakan privasi wajib menyebut bahwa aplikasi memakai YouTube API Services, menautkan Kebijakan Privasi Google (http://www.google.com/policies/privacy), menjelaskan data yang diakses, disimpan, dan dibagikan serta cookie yang dipakai, memberi tautan pencabutan akses (https://security.google.com/settings/security/permissions), dan mencantumkan kontak. Pengguna harus menyetujuinya sebelum memakai aplikasi.
- **III.D**: bila pengguna mencabut akses, data API milik pengguna itu dihapus paling lama 30 hari kalender. Token juga perlu dikonfirmasi ulang secara berkala.
- **III.E.4**: data API yang diizinkan disimpan paling lama 30 hari, lalu dihapus atau disegarkan.

JudolGuard menyimpan komentar, nama dan foto penulis, judul video, metadata channel, dan refresh token.

## Keputusan

1. **Pembersihan harian.** Worker menjalankan `bersihkan_data_kedaluwarsa()` setiap hari pukul 03.00 WIB (cron `0 20 * * *` UTC, antrean `bersihkan-data`). Yang dihapus:

   | Data | Batas |
   |---|---|
   | Channel berstatus `revoked` (token dicabut), beserta seluruh datanya (cascade) | 7 hari sejak status berubah |
   | Pesan (komentar), keputusan, log keputusan | 30 hari sejak disimpan |
   | Thread komentar | 30 hari sejak aktif terakhir |
   | Video (judul) | 30 hari sejak diperbarui |
   | Catatan pelanggaran penulis | 30 hari sejak pelanggaran terakhir |
   | Log galat | 30 hari |
   | Ledger dan ringkasan kuota | 90 hari (bukan data YouTube, hanya angka pemakaian) |

   Channel yang dicabut diberi jeda 7 hari agar kreator sempat menghubungkan ulang bila pencabutan tidak disengaja. Itu tetap jauh di bawah batas 30 hari.

2. **Putuskan channel dari web** mencabut token di Google (`oauth2.googleapis.com/revoke`) lalu langsung menghapus channel beserta semua datanya.

3. **Komentar lama tidak dianalisis ulang.** Thread yang masih ramai bisa membawa balasan lama yang sudah terhapus dari database. Tanpa pencegahan, balasan itu akan dianalisis lagi, dan komentar yang dulu dipulihkan kreator bisa tersembunyi lagi. Setelah pemindaian pertama, worker melewati komentar yang terbit lebih dari 28 hari lalu (`batasUmurKomentarHari`, lebih kecil dari masa simpan 30 hari). Pemindaian pertama tetap membaca komentar lama agar spam yang sudah ada ikut dibersihkan.

4. **Fungsi hanya untuk service role.** `bersihkan_data_kedaluwarsa`, `pesan_kuota`, dan `tandai_kuota_habis` dicabut dari `public`, `anon`, dan `authenticated`. Ada tes yang memastikan pengguna biasa ditolak.

5. **Halaman `/privasi` dan `/ketentuan`** memuat semua butir III.A.1 dan III.A.2. Halaman masuk menautkan keduanya beserta Ketentuan Layanan YouTube. Alamat kontak diambil dari env `KONTAK_EMAIL` saat build.

## Belum dikerjakan

- **Metadata channel** (nama, handle, foto) baru diperbarui saat channel dihubungkan ulang. Fase 4 menambah tugas harian yang memanggil `channels.list?mine=true` (1 unit) untuk channel yang metadatanya lebih tua dari 7 hari. Panggilan yang sama sekaligus mengonfirmasi token masih berlaku (III.D).
- Halaman privasi dan ketentuan perlu ditinjau penasihat hukum sebelum rilis publik.
