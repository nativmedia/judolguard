# Fase 1 — Deteksi

Fase ini bisa diuji tanpa YouTube.

## Alur

```
teks + nama penulis
   │
   ├─ normalisasi()  → { asli, normal, rapat, jejak }
   ├─ prafilter()    → tanda (hanya menandai) + kenaBlocklist
   ├─ klasifikasi()  → 1 request Jev, 4 pertanyaan paralel
   └─ putuskan()     → biarkan | review | hapus | hapus_ban (+ eksekusi?)
```

## Pertanyaan ke Jev

Semua pertanyaan dikirim dalam **satu request**. Menurut dokumentasi TypeSafe, pertanyaan-pertanyaan itu dievaluasi paralel dan independen.

| ID | Tipe | Isi |
|---|---|---|
| `promosi_judol` | noul | Apakah pesan atau nama akun mempromosikan / mengarahkan ke judi online? (dengan `criteria` true/false) |
| `membahas_judol` | noul | Apakah pesan hanya membahas, mengkritik, atau melaporkan judol tanpa mempromosikannya? |
| `kategori` | choice | `judol` / `spam_lain` / `normal` |
| `nama_akun_promosi` | noul | Apakah nama tampilan/handle memuat nama situs atau kata promosi judi? (tambahan, untuk spammer yang teksnya polos) |

State berisi `jenis`, `judul_video`, `penulis` (nama tampilan, handle, nama dinormalisasi), dan `pesan` (teks asli, teks dinormalisasi). Tanda pra-filter **tidak** dimasukkan ke state secara bawaan agar tidak membiaskan Jev. Pengaruhnya bisa diukur dengan varian `dengan_tanda` di skrip evaluasi.

## Kebijakan (bawaan)

| Kondisi | Aksi |
|---|---|
| Penulis di allowlist kreator | biarkan |
| Kena blocklist kreator | hapus (tanpa Jev) |
| promosi ≥ 0,90 dan membahas < 0,30 | hapus |
| promosi ≥ 0,90 tapi membahas ≥ 0,30 | review |
| 0,60 ≤ promosi < 0,90 | review |
| nama_akun_promosi ≥ 0,90 | review |
| lainnya | biarkan |

Mode `review` menurunkan semua aksi hapus menjadi review. Mode `dry_run` (bawaan untuk kreator baru) hanya mencatat. Auto-ban aktif bila pelanggaran yang benar-benar dieksekusi mencapai N (bawaan 3).

## Normalisasi: contoh

| Asli | Normal |
|---|---|
| `𝐒𝐋𝐎𝐓 𝐆𝐀𝐂𝐎𝐑` | `slot gacor` |
| `ｓｌｏｔ ｍａｘｗｉｎ` | `slot maxwin` |
| `🅢🅛🅞🅣`, `🇸🇱🇴🇹`, `Ⓢⓛⓞⓣ` | `slot` |
| `ѕlоt` (Kiril) | `slot` |
| `g4cor m@xw1n` | `gacor maxwin` |
| `G🔥A🔥C🔥O🔥R` | `gacor` |
| `DEWA777` | `dewa777` (angka di ujung sengaja dipertahankan) |

## Hasil uji

- `pnpm test`: 64 test lulus (normalisasi, pra-filter, kebijakan, klien Jev dengan fetch di-mock, validitas dataset).
- `pnpm eval:offline`: pra-filter menandai 95% promosi judol dengan tanda kuat. Tapi 12% komentar normal dan 39% komentar anti-judol juga kena tanda kuat. Itu sebabnya pra-filter tidak boleh memutuskan sendiri.
- `pnpm eval` (Jev sungguhan) belum dijalankan. Lingkungan pengembangan tidak bisa menjangkau `opencode.ai`, jadi skrip ini perlu dijalankan di komputer yang punya `.env`.

## Cara membaca laporan evaluasi

- **FP**: pesan normal, anti-judol, berita, atau spam lain yang akan terhapus otomatis. Prioritas utama: FP = 0 di ambang yang dipakai.
- **FN**: promosi judol yang tidak terhapus otomatis. Sebagian masih tertangkap di antrean review (kolom Review).
- Pilih ambang hapus terendah yang FP-nya 0, lalu cek daftar kesalahan di bawah tabel.
