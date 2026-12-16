# 0006 — Struktur aplikasi web

Status: **diterapkan** 2026-12-16 (Fase 2).

## Keputusan

1. **Next.js 16 (App Router).** Versi terbaru saat dibangun (16.5.2). Hal yang berbeda dari Next 14/15:
   - `middleware.ts` sekarang bernama `proxy.ts` dengan fungsi `proxy()`, selalu berjalan di Node. Proxy hanya menyegarkan sesi Supabase dan mengalihkan halaman terlindungi ke `/masuk`. Pengecekan hak akses yang sebenarnya tetap di server (RLS dan `butuhPengguna()`).
   - `params`, `searchParams`, dan `cookies()` berupa Promise.
   - Turbopack tidak mengubah `./x.js` menjadi `x.ts` di paket workspace. Impor relatif di `packages/*` ditulis tanpa ekstensi. Worker tetap memakai `.js` karena dijalankan lewat `tsx`.

2. **Supabase Auth** lewat `@supabase/ssr`. Sesi dibaca dengan `auth.getClaims()`, yang memverifikasi JWT, bukan `getSession()`.

3. **Dua sumber data di balik satu antarmuka** (`lib/data`). `sumberSupabase` membaca lewat RLS dengan sesi pengguna. `sumberDemo` memakai data contoh. Halaman tidak tahu sumber mana yang dipakai.

4. **Mode demo** aktif bila `JUDOLGUARD_DEMO=1`, atau di luar production saat `NEXT_PUBLIC_SUPABASE_URL` kosong. Tujuannya agar tampilan bisa dicek tanpa menyiapkan Supabase dan Google. Di production tanpa konfigurasi, web gagal dengan pesan yang menyebut nama variabel yang kurang (nilainya tidak pernah ditampilkan).

5. **Semua perubahan status lewat `ajukan_aksi()`** (fungsi SQL `security definer` yang memeriksa kepemilikan). Web tidak pernah memanggil YouTube untuk moderasi. Fungsi itu menandai keputusan sebagai `antre` dan mengirim `NOTIFY`, lalu worker mengeksekusinya. Aksi manual selalu dijalankan, juga dalam mode uji coba.

6. **Panggilan YouTube di web hanya dua**, keduanya di route handler server: tukar kode OAuth saat menghubungkan channel (`channels.list?mine=true`, 1 unit, dicatat di pencatat kuota yang sama dengan worker) dan pencabutan token saat channel diputuskan.

7. **OAuth channel** memakai parameter `state` acak 32 byte di cookie httpOnly (path `/api/youtube`, 10 menit) yang juga mengikat ID pengguna, dibandingkan dengan `timingSafeEqual`. Satu channel YouTube hanya boleh dimiliki satu akun JudolGuard.

8. **Validasi masukan dengan zod** di semua server action (`lib/validasi.ts`). Aturan regex dari kreator dibatasi 120 karakter, harus valid dengan flag `iu`, dan pola yang rawan backtracking berlebihan (misalnya `(a+)+`) ditolak. Tujuan redirect setelah login hanya boleh jalur internal.

9. **Satu file `.env` di root** untuk web, worker, dan skrip. `next.config.ts` dan worker memuatnya dengan `dotenv` tanpa menimpa variabel yang sudah ada, jadi env dari platform hosting tetap menang.

10. **Tampilan**: Tailwind v4 dan komponen bergaya shadcn/ui di atas paket `radix-ui`, tema hijau zamrud dengan mode terang dan gelap (`next-themes`), font Plus Jakarta Sans. Grafik harian memakai Recharts dengan dua warna kategori yang sudah divalidasi untuk buta warna, legenda, tooltip, dan tombol "Lihat tabel".

## Alternatif yang tidak dipilih

- **Memanggil YouTube langsung dari server action** saat kreator menekan Pulihkan. Lebih cepat, tapi kuota, coba ulang, dan pengelompokan 50 ID jadi tersebar di dua tempat. Dengan `NOTIFY`, worker biasanya mengeksekusi dalam hitungan detik.
- **Data demo lewat Supabase lokal.** Lebih realistis, tapi butuh Docker dan langkah tambahan hanya untuk melihat tampilan.
