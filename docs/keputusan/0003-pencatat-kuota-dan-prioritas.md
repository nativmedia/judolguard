# 0003 — Pencatat kuota YouTube dan prioritas

Status: **diterapkan** 2026-12-16 (Fase 2).

## Konteks

Kuota YouTube Data API dipakai bersama oleh semua kreator dalam satu project Google Cloud. Default 10.000 unit per hari, reset tengah malam waktu Pasifik (lihat catatan zona waktu di bawah). Permintaan yang tidak valid tetap memakai minimal 1 unit.

Biaya dari Quota Calculator resmi (dibaca 2026-12-16):

| Method | Unit |
|---|---|
| `channels.list`, `videos.list`, `comments.list`, `commentThreads.list`, `liveBroadcasts.list` | 1 |
| `comments.setModerationStatus`, `comments.delete` | 50 |
| `liveChatMessages.list` / `streamList` | 5 |
| `liveChatMessages.delete` | 20 |
| `liveChatBans.insert` | 200 |

Sumber:
- https://developers.google.com/youtube/v3/determine_quota_cost
- https://developers.google.com/youtube/v3/getting-started#quota
- https://developers.google.com/youtube/v3/docs/errors (`quotaExceeded`, `rateLimitExceeded`)

Catatan zona waktu: reset mengikuti tengah malam di `America/Los_Angeles`. Saat Pasifik memakai PST (UTC−8, sekitar November–Maret) reset jatuh pukul 15.00 WIB, dan saat PDT (UTC−7) pukul 14.00 WIB. Kode memakai `Intl` dengan zona `America/Los_Angeles`, jadi pergantian jam musim panas ditangani otomatis (ada tesnya).

## Keputusan

- `PencatatKuota` (`packages/youtube/src/kuota.ts`) **memesan unit sebelum memanggil API**, lalu mencatat hasilnya ke `quota_ledger`. Pemesanan di Postgres atomik: `update quota_harian set terpakai = terpakai + n where terpakai + n <= batas_efektif and habis_at is null`.
- Setiap panggilan punya prioritas. Prioritas rendah hanya boleh memakai sebagian dari kuota harian, sehingga sisa kuota selalu tersedia untuk yang penting:

  | Prioritas | Boleh dipakai sampai |
  |---|---|
  | `pemulihan` (Pulihkan dari kreator), `koneksi`, `live_hapus` | 100% |
  | `live_baca` | 95% |
  | `komentar_hapus` | 90% |
  | `komentar_baca`, `deteksi_live` | 80% |

  Akibatnya, pada hari yang sibuk, polling komentar berhenti lebih dulu, sementara live chat dan tombol Pulihkan tetap jalan.
- Bila YouTube membalas `quotaExceeded`, hari itu ditandai habis (`habis_at`) dan semua panggilan ditolak secara lokal sampai hari Pasifik berikutnya. Aksi yang sudah antre ditunda 15 menit lalu dicoba lagi, bukan dibuang.
- Batas harian diatur lewat env `YT_KUOTA_HARIAN` (default 10000) agar bisa dinaikkan setelah pengajuan kenaikan kuota disetujui.
