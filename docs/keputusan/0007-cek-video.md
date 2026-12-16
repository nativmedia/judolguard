# 0007 — Fitur "Cek video"

Status: **diterapkan** 2026-12-16 (Fase 2, tambahan atas permintaan kreator).

## Konteks

Kreator ingin memeriksa satu video tertentu dengan menempelkan tautannya. Pemindaian rutin ([keputusan 0004](0004-pemindaian-komentar.md)) hanya mengikuti komentar baru. Komentar lama di video lama, atau video yang komentarnya sudah lewat 28 hari, tidak tersentuh.

Kreator memilih opsi **"Keduanya"**:
- **Video channel sendiri**: semua komentar diperiksa dan ditangani sesuai mode channel (otomatis, review dulu, atau uji coba). Hasilnya masuk Riwayat aksi dan Review seperti komentar lain.
- **Video channel lain**: hanya laporan. YouTube hanya mengizinkan pemilik channel memoderasi komentar, jadi JudolGuard tidak bisa menyembunyikan apa pun di sana.

## Fakta API (dibaca 2026-12-16)

- `videos.list` (https://developers.google.com/youtube/v3/docs/videos/list, resource di https://developers.google.com/youtube/data/reference/rest/v3/videos): `snippet.channelId` adalah "the channel that the video was uploaded to". Nilai ini dibandingkan dengan ID channel kreator untuk menentukan video sendiri atau bukan. `snippet.thumbnails` berisi gambar `default`, `medium`, `high`, dan lainnya. Biaya 1 unit.
- `commentThreads.list` (https://developers.google.com/youtube/v3/docs/commentThreads/list): filter `videoId`, `maxResults` 1–100, `order=time` (bawaan), `textFormat=plainText`. Field `replies` hanya berisi sebagian balasan; semua balasan diambil dengan `comments.list?parentId=` (https://developers.google.com/youtube/v3/docs/comments/list). Biaya 1 unit per halaman.
- Galat `commentsDisabled` (komentar dinonaktifkan), `videoNotFound`, dan `forbidden` (https://developers.google.com/youtube/v3/docs/errors).
- Biaya kuota: https://developers.google.com/youtube/v3/determine_quota_cost. Kuota bawaan 10.000 unit per hari per project, reset tengah malam waktu Pasifik (15.00 WIB, atau 14.00 WIB saat musim panas AS).

## Keputusan

1. **Alur.** Web memanggil fungsi SQL `minta_periksa_video(channel, video)` yang memeriksa kepemilikan, status channel, duplikat, dan batas harian, lalu membuat baris `video_checks` berstatus `antre` dan mengirim `pg_notify('judolguard_periksa')`. Worker (antrean `periksa-video`) mengklaim baris itu, membaca komentar, menganalisis, dan mengisi ringkasan. Web memuat ulang halaman tiap 5 detik selama ada pemeriksaan yang berjalan. Panggilan YouTube dan Jev tetap hanya di worker.
2. **Video sendiri.**
   - Membaca sampai 10 halaman thread (1.000 komentar teratas terbaru) beserta semua balasannya.
   - Komentar disimpan sebagai pesan biasa lalu melewati analisis dan kebijakan yang sama dengan pemindaian rutin, termasuk mode channel. Komentar yang sudah pernah dianalisis tidak dianalisis ulang.
   - Tanpa batas umur komentar, karena tujuan fitur ini justru memeriksa komentar lama. Thread tidak didaftarkan untuk dipantau balasannya.
   - Hasil ditampilkan di Riwayat aksi dengan saringan `?video=`.
3. **Video channel lain.**
   - Membaca paling banyak 300 komentar terbaru, dan hanya 5 balasan pertama yang ikut di tiap thread (tanpa `comments.list` tambahan).
   - Komentar pemilik video sendiri dilewati.
   - Penilaian memakai ambang dan daftar kata kreator, tanpa daftar penulis dan tanpa hitungan pelanggaran, karena keduanya milik channel kreator.
   - Hanya komentar yang terdeteksi judol atau perlu dicek yang disimpan (`video_check_items`). Tidak ada keputusan moderasi yang dibuat.
   - `forbidden` di video channel lain (mis. video khusus anggota) tidak menandai channel kreator kehilangan izin.
4. **Batas biaya.**
   - 20 pemeriksaan per channel per 24 jam (dicek di database).
   - Satu video tidak bisa diperiksa dua kali bersamaan (indeks unik parsial).
   - Biaya YouTube per pemeriksaan: 1 unit `videos.list`, ditambah paling banyak 10 unit `commentThreads.list`, ditambah 1 unit per halaman balasan untuk video sendiri.
   - Pemakaian kuota lewat pencatat kuota berprioritas `komentar_baca` ([keputusan 0003](0003-pencatat-kuota-dan-prioritas.md)), jadi cadangan untuk aksi moderasi tetap terjaga.
   - Biaya Jev untuk video lain dibatasi 300 komentar per pemeriksaan dan dicatat di `jev_usage`.
5. **Retensi.** `video_checks` dan `video_check_items` ikut dihapus setelah 30 hari oleh `bersihkan_data_kedaluwarsa()` ([keputusan 0005](0005-retensi-data.md)). Halaman privasi menyebut data video channel lain yang disimpan.
6. **Masukan tautan.** `uraiVideoId` (zod, di web) menerima `youtube.com/watch?v=`, `youtu.be/`, `/shorts/`, `/live/`, `/embed/`, `/v/`, `m.`, `music.`, `youtube-nocookie.com`, atau ID 11 karakter. Domain lain ditolak. Database memeriksa ulang pola ID.

## Konsekuensi

- Komentar yang pernah dipulihkan kreator lalu datanya terhapus setelah 30 hari bisa disembunyikan lagi bila videonya dicek ulang. Kreator bisa memulihkannya lagi (status `heldForReview` selalu bisa dipulihkan, [keputusan 0001](0001-status-hapus-komentar.md)) atau menambahkan penulisnya ke daftar izinkan. Menyimpan daftar komentar yang dipulihkan lebih dari 30 hari akan melanggar batas simpan III.E.4.
- Video dengan lebih dari 1.000 thread (video sendiri) atau 300 komentar (video lain) hanya diperiksa sebagian. Tampilan memberi tahu bila hasilnya terpotong.
- Pada mode otomatis, mengecek video lama bisa langsung menyembunyikan banyak komentar sekaligus. Itu sesuai pilihan kreator, dan semuanya bisa dipulihkan dari Riwayat aksi.
