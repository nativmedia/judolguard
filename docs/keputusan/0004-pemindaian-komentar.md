# 0004 — Strategi pemindaian komentar video

Status: **diterapkan** 2026-12-16 (Fase 2).

## Konteks

Fakta dari dokumentasi resmi (dibaca 2026-12-16):
- `commentThreads.list` dengan `allThreadsRelatedToChannelId` mengembalikan thread di semua video channel, `order=time`, `maxResults` 1–100, 1 unit per panggilan. Komentar di postingan komunitas tidak ikut.
- `replies.comments` di thread hanya memuat sebagian balasan. Daftar lengkap diambil dengan `comments.list?parentId=` (1 unit, maksimal 100 per halaman).
- `commentThreads.list` menerima hingga 50 ID thread per panggilan lewat parameter `id`.
- Urutan `time` mengikuti waktu thread dibuat, jadi balasan baru di thread lama tidak membuat thread itu naik ke halaman pertama.
- `comments.setModerationStatus` menerima hingga 50 ID per panggilan, 50 unit.

Sumber:
- https://developers.google.com/youtube/v3/docs/commentThreads/list
- https://developers.google.com/youtube/v3/docs/comments/list
- https://developers.google.com/youtube/v3/docs/comments/setModerationStatus

## Keputusan

1. **Watermark + tumpang tindih.** Worker membaca halaman thread terbaru sampai melewati `comment_cursor_published_at` dikurangi 10 menit (tumpang tindih untuk komentar yang telat muncul). Pesan yang sudah tersimpan dilewati (unik per `yt_id`). Pada pemindaian pertama hanya 2 halaman (200 thread terbaru) yang dibaca, agar channel besar tidak menghabiskan kuota di hari pertama. Watermark hanya maju bila pemindaian tuntas.
2. **Balasan.** Bila `totalReplyCount` lebih besar dari jumlah balasan yang ikut di thread, balasan lengkap diambil lewat `comments.list?parentId=` (maksimal 3 halaman).
3. **Cek ulang thread aktif.** Karena spam judol sering ditaruh sebagai balasan di thread lama yang ramai, setiap 10 menit worker memeriksa ulang thread yang aktif dalam 3 hari terakhir (maksimal 100 thread, 50 ID per panggilan). Bila `totalReplyCount` bertambah, balasan baru diambil.
4. **Komentar milik kreator sendiri tidak dianalisis.**
5. **Eksekusi dikelompokkan.** Aksi antre dikelompokkan per channel dan jenis (status target + ban), dikirim 50 ID per panggilan. Urutan: Pulihkan dulu, lalu ban, lalu sembunyikan. Bila YouTube menjawab `commentNotFound` untuk satu kelompok, kelompok dibelah dua berulang kali agar komentar yang hilang tidak menggagalkan yang lain.
6. **Coba ulang.** Galat sementara (5xx, `rateLimitExceeded`, jaringan) dicoba ulang dengan jeda 1, 5, 15, lalu 60 menit, maksimal 5 kali. Galat tingkat channel (token dicabut, izin hilang) menandai channel dan menghentikan pemindaiannya.

## Perkiraan biaya per channel

Polling tiap 2 menit, satu halaman per putaran: sekitar 720 unit/hari. Cek ulang thread aktif: sekitar 144–288 unit/hari. Moderasi: 50 unit per 50 komentar.
