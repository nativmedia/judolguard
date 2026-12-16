# 0001 — Status YouTube untuk "hapus" komentar video

Status: **diputuskan** 2026-12-16 oleh pemilik produk. Pilihan: `heldForReview`.

## Konteks

`comments.setModerationStatus` menerima `heldForReview`, `published`, atau `rejected`. Dokumentasi resmi menyatakan:

> After a comment's moderation status is set to `rejected`, it can't be changed to `published`.

`banAuthor=true` hanya valid bersama `rejected`. Biaya kuota sama: 50 unit per call, maksimal 50 ID.
Sumber: https://developers.google.com/youtube/v3/docs/comments/setModerationStatus

## Keputusan

- **Hapus otomatis** dan tombol **Hapus** di antrean review memakai `heldForReview`. Komentar hilang dari publik, tetap ada di tab "Ditahan untuk ditinjau" di YouTube Studio, dan tombol **Pulihkan** mengembalikannya ke `published`.
- Tidak ada pengaturan per kreator untuk beralih ke `rejected` pada hapus otomatis.
- Status `rejected` hanya dipakai bila kreator **sendiri** menekan "Hapus + Ban" atau "Ban", atau saat auto-ban yang ia aktifkan terpicu. Hanya dengan `rejected` YouTube mengizinkan `banAuthor`. Komentar ini tidak bisa dipulihkan, dan UI wajib menjelaskannya sebelum aksi dijalankan.

Pilihan lain yang dipertimbangkan: selalu `rejected` (permanen, salah hapus tidak bisa dipulihkan) dan pengaturan per kreator (menambah satu opsi lagi di UI).

## Akibat ke desain

- Kolom `channel_settings.aksi_komentar` dihapus dari rencana skema.
- Live chat tidak terpengaruh: `liveChatMessages.delete` memang menghapus pesan, jadi live chat tidak punya fitur Pulihkan.
