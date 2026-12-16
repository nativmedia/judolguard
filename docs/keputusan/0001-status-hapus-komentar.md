# 0001 — Status YouTube untuk "hapus" komentar video

Status: **diusulkan** (menunggu pilihan pemilik produk). Tanggal 2026-12-16.

## Konteks

`comments.setModerationStatus` menerima `heldForReview`, `published`, atau `rejected`. Dokumentasi resmi menyatakan:

> After a comment's moderation status is set to `rejected`, it can't be changed to `published`.

`banAuthor=true` hanya valid bersama `rejected`. Biaya kuota sama (50 unit per call, maksimal 50 ID).
Sumber: https://developers.google.com/youtube/v3/docs/comments/setModerationStatus

## Pilihan

1. `heldForReview`: komentar hilang dari publik dan bisa dipulihkan ke `published`.
2. `rejected`: permanen. Tidak bisa dipulihkan, tapi bisa sekaligus ban penulis.
3. Pengaturan per kreator: bawaan `heldForReview`, dan kreator boleh memilih `rejected`.

## Usulan

Opsi 3. Tombol **Pulihkan** di aplikasi hanya bisa bekerja untuk komentar `heldForReview`. Untuk komentar `rejected`, UI menjelaskan bahwa YouTube tidak mengizinkan pemulihan. Aksi "Hapus + Ban" selalu memakai `rejected` + `banAuthor`.

Live chat tidak terpengaruh: `liveChatMessages.delete` memang menghapus pesan.
