# JudolGuard — Rencana Arsitektur (disetujui 16 Des 2026)

Disusun 16 Des 2026 setelah membaca dokumentasi TypeSafe (llms.txt, API, State, Primitives, Noul, Choice, Score, Confidence, cookbook Twitch chat filter), halaman OpenCode Go, dan referensi resmi YouTube Data API v3 (commentThreads.list, comments.setModerationStatus, liveChatMessages.streamList, liveChatBans.insert, Quota Calculator).

---

## 1. Temuan penting dari dokumentasi

### YouTube Data API v3
| Hal | Fakta dari dokumentasi resmi | Dampak ke desain |
|---|---|---|
| `comments.setModerationStatus` | Status: `heldForReview`, `published`, `rejected`. Maks **50 ID per call**. `banAuthor=true` hanya bila `rejected`. **"After a comment's moderation status is set to `rejected`, it can't be changed to `published`."** Menolak komentar induk juga menyembunyikan semua balasannya. Scope `youtube.force-ssl`. Biaya **50 unit**. | `rejected` **tidak bisa dipulihkan**. Diputuskan: "hapus" = `heldForReview` (hilang dari publik, bisa dipulihkan). `rejected` hanya untuk aksi ban. Lihat docs/keputusan/0001. |
| `commentThreads.list` | `allThreadsRelatedToChannelId` + `order=time`, maks 100/halaman, **1 unit**. `moderationStatus=heldForReview` butuh OAuth pemilik. Komentar di postingan komunitas tidak ikut. | Polling murah per channel. Balasan (reply) tidak semuanya ikut → ambil via `comments.list?parentId=` (1 unit) bila `totalReplyCount` bertambah. |
| Live chat | `liveChatMessages.streamList` (server-streaming, latensi rendah) tersedia. Stream ditutup server tiap **~10 detik**, lalu buka lagi dengan `nextPageToken`. **5 unit per call** (sama dengan `list`). | Satu live ≈ 6 call/menit ≈ **1.800 unit/jam**. |
| Hapus/ban live | `liveChatMessages.delete` **20 unit**. `liveChatBans.insert` **200 unit** (permanent atau temporary + `banDurationSeconds`). | Ban mahal → auto-ban hanya setelah N pelanggaran, dan dihitung ketat oleh pencatat kuota. |
| Deteksi live | `liveBroadcasts.list` (`mine=true`, `broadcastStatus=active`) **1 unit**. `search.list` punya kuota terpisah 100 call/hari. | Pakai `liveBroadcasts.list`, interval adaptif. |
| Kuota | Default **10.000 unit/hari per project Google Cloud** untuk semua kreator bersama, reset tengah malam waktu Pasifik (15.00 WIB). | Kenaikan kuota wajib sebelum banyak kreator. Form: YouTube API Services Audit & Quota Extension. |
| Verifikasi OAuth | `youtube.force-ssl` adalah scope **sensitif**. Tanpa verifikasi: layar "Google hasn't verified this app", maks 100 pengguna. | Butuh homepage, kebijakan privasi di domain sendiri, domain terverifikasi di Search Console, video demo alur OAuth. |

**Perkiraan kuota per kreator per hari (default 10.000 unit untuk semua):**
- Polling komentar tiap 2 menit: ~720 unit
- Cek live tiap 5 menit (lebih cepat saat ada jadwal live): ~300 unit
- 1 jam live chat: ~1.800 unit (+20/hapus, +200/ban)
- Moderasi komentar: 50 unit per batch hingga 50 komentar

Artinya kuota default cukup untuk uji coba dengan 1–3 kreator. Untuk SaaS sungguhan, ajukan kenaikan kuota sejak Fase 2.

### TypeSafe / Jev (lewat OpenCode Go)
- Endpoint: `POST https://opencode.ai/inference/go/systemone/v1/systemone`, body `{ model: "jev-1.14", state, questions }`, respons `{ model, answers, usage }`. Contoh resmi OpenCode memakai bentuk yang sama.
- Noul → `noul` (probabilitas "ya", tanpa `confidence`). Choice → `choice`, `probabilities`, `confidence`. Pertanyaan dalam satu request dievaluasi paralel dan independen.
- Saran dokumentasi yang saya ikuti:
  - State berupa objek JSON bernama; pertanyaan merujuk field dengan path ber-backtick, misalnya `` `pesan.teks_asli` ``.
  - ID pertanyaan tidak dikirim ke model, jadi kalimat pertanyaan harus lengkap.
  - Choice selalu memilih satu opsi → kategori `normal` tetap ada, tapi keputusan hapus bertumpu pada Noul `promosi_judol`.
  - Ambang Noul dipasang pada nilai `noul` itu sendiri. Ambang Choice dipasang pada probabilitas opsi yang dipakai, bukan `confidence`.
  - Pakai `criteria` `true`/`false` pada Noul bila batasnya halus (promosi vs membahas). Saya akan uji dengan dan tanpa criteria di skrip evaluasi.
- Usulan tambahan (opsional, saya ukur di Fase 1): Noul keempat `nama_akun_promosi`, khusus menilai nama tampilan/handle. Modelnya: spammer menaruh nama situs di nama akun walau teksnya polos ("mantap bang 🔥").
- Batching: untuk komentar video, beberapa komentar bisa ditanyakan dalam satu request (pertanyaan per komentar merujuk `` `komentar[3]` ``). Ini lebih hemat dan cepat. Saya bandingkan akurasinya dengan satu request per komentar di Fase 1. Live chat tetap satu request per pesan, dijalankan paralel.

---

## 2. Arsitektur

```
                ┌──────────────────────────── Supabase ───────────────────────────┐
 Kreator ──▶ Next.js (Vercel)  ──RLS──▶ Postgres: channels, settings, rules,      │
 (Google      App Router, UI ID        messages, decisions, quota_ledger, ...    │
  login)      shadcn, dark/light       + pg-boss (antrean job, schema `pgboss`)  │
                │  Server Actions ──────────────────▲──────────────────────────┘
                │  (Pulihkan/Ban/Review → enqueue job)│
                                                      │ service role
                                     ┌────────────────┴─────────────────────┐
                                     │ Worker Node (Railway/Fly/VPS)        │
                                     │  • scheduler: poll-comments per kanal │
                                     │  • live-detector                      │
                                     │  • live-chat streamer (1 loop/live)   │
                                     │  • classify → policy → act            │
                                     │  • QuotaLedger (prioritas live chat)  │
                                     └──────┬──────────────────┬────────────┘
                                            │                  │
                                    YouTube Data API v3   OpenCode Go → Jev
```

### Struktur repo (pnpm workspace, TypeScript)
```
apps/web        Next.js App Router, Tailwind, shadcn/ui, Supabase Auth Google
apps/worker     Node 22, pg-boss, loop live chat, cron poll komentar
packages/core   normalisasi, pra-filter, klien Jev, kebijakan, skema zod  ← Fase 1
packages/youtube klien YouTube + QuotaLedger + mapping error
packages/db     migrasi SQL Supabase, tipe hasil generate
data/           dataset uji berlabel (JSONL)
scripts/eval    evaluasi Jev pada dataset
```

### Alur deteksi (packages/core)
1. **normalize(text)** → `{ asli, normal, jejak }`: NFKC, peta huruf matematika/fullwidth/bulat/kotak (𝐒𝐋𝐎𝐓, ｓｌｏｔ, Ⓢ, 🅂), homoglyph Kiril/Yunani, leet (4→a, 0→o, 1→i/l, 3→e, 5→s, 7→t), hapus zero-width, rapatkan huruf yang dipisah spasi/titik/emoji ("s.l.o.t", "g a c o r"). Angka khas judol (77, 88, 777) dipertahankan di token terpisah agar tidak hilang oleh leet.
2. **prefilter(normal, author, rules)** → daftar hit (kata, pola, nama situs). Hanya **menandai**. Satu pengecualian: pola blocklist persis yang dimasukkan kreator memutus langsung tanpa Jev.
3. **classify()** → satu request Jev: state `{ jenis, judul_video, penulis: {nama_tampilan, handle}, pesan: {teks_asli, teks_normal}, tanda_prafilter }`, pertanyaan `promosi_judol` (noul), `membahas_judol` (noul), `kategori` (choice: judol / spam_lain / normal), plus opsional `nama_akun_promosi`.
4. **decide(answers, settings)**, fungsi murni yang mudah dites:
   - allowlist penulis/kata → `biarkan`
   - blocklist persis → `hapus`
   - `promosi ≥ ambang_hapus` dan `membahas < ambang_membahas` (default 0,3) → `hapus`
   - `ambang_review ≤ promosi < ambang_hapus`, atau promosi tinggi tapi membahas juga tinggi → `review`
   - selain itu → `biarkan`
   - mode `dry_run`: aksi dicatat, tidak dieksekusi. Mode `review_saja`: `hapus` diturunkan jadi `review`.
   - auto-ban bila pelanggaran penulis ≥ N.
5. Simpan `messages` + `decisions` (skor mentah Jev disimpan utuh), lalu enqueue job aksi YouTube.

### Kuota (packages/youtube/QuotaLedger)
- Tabel biaya per method diambil dari Quota Calculator dan disimpan sebagai konstanta.
- Sebelum call: `reserve(units, prioritas)`. Sesudah call: catat ke `quota_ledger` (hari = tanggal waktu Pasifik).
- Prioritas: hapus live > baca live > hapus komentar > baca komentar > deteksi live. Bila sisa kuota di bawah cadangan (mis. 20%), job berprioritas rendah ditunda.
- `quotaExceeded`/403 → semua job ditahan sampai reset 15.00 WIB, error dicatat, admin melihatnya di dashboard.

### Keamanan
- Refresh token dienkripsi AES-256-GCM di worker/server (kunci `TOKEN_ENC_KEY` di env), disimpan di tabel `channel_secrets` yang **tidak punya policy select** (hanya service role).
- `OPENCODE_API_KEY` hanya dibaca di worker dan skrip eval dari `.env`. Tidak ada di kode, frontend, log, atau commit. `.env*` masuk `.gitignore`, dan logger menyamarkan header Authorization.
- `invalid_grant` (token dicabut) → channel ditandai `revoked`, polling berhenti, kreator diminta menghubungkan ulang. 403 `forbidden`/`insufficientPermissions` → `no_permission`.

---

## 3. Skema database (Supabase Postgres)

```sql
plans            (id, kode, nama, batas jsonb)                       -- siap berlangganan, belum ada pembayaran
profiles         (id → auth.users, nama, role 'creator'|'admin', plan_id, created_at)
channels         (id, owner_id → profiles, yt_channel_id unik, judul, thumbnail,
                  status 'active'|'revoked'|'no_permission'|'paused',
                  last_comment_poll_at, comment_cursor_published_at, created_at)
channel_secrets  (channel_id PK, refresh_token_enc bytea, iv, tag, scopes text[], updated_at)  -- tanpa policy RLS
channel_settings (channel_id PK, mode 'auto'|'review'|'dry_run',
                  ambang_hapus 0.90, ambang_review 0.60, ambang_membahas 0.30,
                  live_aktif bool, auto_ban bool, auto_ban_setelah int 3)
word_rules       (id, channel_id, jenis 'blocklist'|'allowlist'|'prafilter',
                  cocok 'persis'|'mengandung'|'regex', target 'teks'|'penulis', pola, created_at)
author_rules     (id, channel_id, yt_author_channel_id, nama, jenis 'allow'|'block')
videos           (yt_video_id PK, channel_id, judul, published_at)
live_sessions    (id, channel_id, yt_video_id, live_chat_id, status 'live'|'ended',
                  page_token, started_at, ended_at, pesan_diperiksa int)
messages         (id, channel_id, sumber 'komentar'|'live_chat', yt_id unik, yt_parent_id,
                  yt_video_id, live_session_id, author_channel_id, author_nama, author_handle,
                  teks_asli, teks_normal, prafilter_hits jsonb, published_at, created_at)
decisions        (id, message_id, model, jawaban jsonb, promosi, membahas, kategori,
                  kategori_prob jsonb, versi_kebijakan, mode,
                  aksi 'biarkan'|'review'|'hapus'|'hapus_ban',
                  status 'tercatat'|'dieksekusi'|'gagal'|'dipulihkan'|'disetujui',
                  dieksekusi_at, error, ditinjau_oleh, ditinjau_at, created_at)
author_strikes   (channel_id, author_channel_id, jumlah, terakhir_at, banned_at, PK(channel_id, author_channel_id))
quota_ledger     (id, hari_pt date, method, unit, channel_id, prioritas, sukses, created_at)
jev_usage        (id, hari date, channel_id, request, input_tokens, output_tokens)
error_log        (id, channel_id, sumber, kode, pesan, konteks jsonb, created_at)
-- pg-boss membuat schema sendiri: pgboss
```
Indeks: `messages(channel_id, created_at desc)`, `decisions(status, aksi)`, `quota_ledger(hari_pt)`.

**RLS:** semua tabel per kanal memakai policy `exists (select 1 from channels c where c.id = channel_id and c.owner_id = auth.uid())`. `profiles` hanya baris sendiri. Admin dibaca lewat route server dengan service role setelah memeriksa `role = 'admin'`, bukan lewat policy longgar. `channel_secrets`, `quota_ledger`, `jev_usage`, `error_log` tanpa policy untuk pengguna.

---

## 4. Urutan fase

**Fase 1 — Deteksi (bisa dites tanpa YouTube)** (selesai, lihat [fase-1-deteksi.md](fase-1-deteksi.md))
- `packages/core`: normalize, prefilter, klien Jev (zod untuk request/respons, retry/backoff, timeout), decide.
- Dataset ≥ 80 contoh (target ~120) berlabel dalam bahasa Indonesia sehari-hari: promosi judol (huruf fancy, emoji, spasi/titik, nama akun berisi situs), anti-judol, diskusi berita judol, spam lain (pinjol, investasi bodong, bot), komentar normal (termasuk yang menyebut "slot waktu", "pulau Dewata", "dewa banget").
- `scripts/eval`: jalankan Jev → tabel FP/FN di ambang 0,5 s.d. 0,95, varian dengan/tanpa criteria, batch vs satuan, plus biaya token. Metrik utama: FP pada komentar normal/anti-judol = 0.
- Unit test (vitest): normalisasi, kebijakan, pencatat kuota.

**Fase 2 — YouTube komentar + dashboard** (selesai, lihat [fase-2-youtube-dasbor.md](fase-2-youtube-dasbor.md))
- Login Google (Supabase Auth). Hubungkan channel lewat OAuth terpisah (scope `youtube.force-ssl`, `access_type=offline`, `prompt=consent`) agar refresh token tersimpan terenkripsi.
- Onboarding (mode, ambang), worker polling komentar (+ balasan), aksi moderasi batch 50 ID.
- Dashboard, feed tindakan (Pulihkan/Ban), antrean review (massal), pengaturan, dry run. YouTube API di-mock di test.
- Tambahan: "Cek video" per tautan (video sendiri ditindak sesuai mode, video channel lain hanya laporan). Lihat keputusan 0007.
- Mode sungguhan di komputer kreator: Supabase terkelola, worker lewat Session pooler, pemeriksa `pnpm cek:env`. Lihat keputusan 0008 dan `docs/panduan-mode-sungguhan.md`.

**Fase 3 — Live chat**
- Deteksi live adaptif, loop `streamList` per live (fallback `list` + `pollingIntervalMillis`), hapus dalam hitungan detik, auto-ban (`liveChatBans` permanent/temporary), panel "live yang dipantau".

**Fase 4 — Admin & rilis**
- Admin: daftar kreator, pemakaian kuota per method/hari, biaya Jev, error terakhir. Polish UI.
- Penyegaran metadata channel tiap ≤ 30 hari sesuai kebijakan YouTube ([keputusan 0005](keputusan/0005-retensi-data.md)).
- README: deploy (Vercel + Supabase + worker di Railway/Fly), langkah verifikasi OAuth (scope sensitif) dan form kenaikan kuota YouTube.

Di akhir tiap fase: test dijalankan, ringkasan, dan daftar yang perlu disiapkan.

---

## 5. Yang perlu disiapkan (ringkas)
- **Sekarang (Fase 1):** `.env` berisi `OPENCODE_API_KEY` di folder JudolGuard di komputer Anda. Container saya tidak bisa menjangkau `opencode.ai` (jaringannya dibatasi), jadi skrip evaluasi dijalankan di komputer Anda. Pilihan lain: izinkan host `opencode.ai` di pengaturan jaringan sesi.
- **Fase 2:** project Supabase, project Google Cloud (YouTube Data API v3 aktif, OAuth client Web, consent screen), domain untuk homepage dan kebijakan privasi. Langkah rinci: [fase-2-youtube-dasbor.md](fase-2-youtube-dasbor.md#yang-perlu-disiapkan-untuk-mencoba-dengan-channel-sungguhan).
- **Fase 3–4:** host worker (Railway/Fly/VPS), pengajuan kenaikan kuota dan verifikasi OAuth.
