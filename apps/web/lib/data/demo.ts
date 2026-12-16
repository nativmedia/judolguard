import "server-only";
import type { BarisAturanKata, BarisAturanPenulis, BarisPengaturan } from "@judolguard/db";
import { hariIniWib } from "@/lib/format";
import type {
  ChannelRingkas,
  FilterFeed,
  ItemKeputusan,
  ItemLaporanVideo,
  Pemeriksaan,
  StatHari,
  SumberData,
} from "./tipe";

/**
 * Data contoh untuk mode demo. Tidak ada yang disimpan; semua dihitung ulang tiap request.
 * Teks komentar dibuat mirip pola spam judol yang sering muncul (huruf fancy, angka, spasi).
 */
export const CHANNEL_DEMO = "00000000-0000-4000-8000-000000000001";

const MENIT = 60_000;

function acak(benih: number) {
  let x = benih;
  return () => {
    x = (x * 1103515245 + 12345) % 2147483648;
    return x / 2147483648;
  };
}

type Contoh = Omit<ItemKeputusan, "id" | "createdAt" | "video" | "pesan"> & {
  menitLalu: number;
  teks: string;
  nama: string;
  handle: string | null;
  video: number;
  balasan?: boolean;
};

const VIDEO = [
  // ID video YouTube selalu 11 karakter.
  { id: "demoVideo01", judul: "Nasi Goreng Kampung 10 Menit, Anak Kos Wajib Coba" },
  { id: "demoVideo02", judul: "Ngopi Sore di Bandung: 5 Kedai yang Jarang Orang Tahu" },
  { id: "demoVideo03", judul: "Live Masak Bareng: Rendang Tanpa Santan Pecah" },
];

const sembunyi = {
  status: "dieksekusi",
  statusYt: "heldForReview",
  aksi: "hapus",
  aksiKebijakan: "hapus",
  mode: "auto",
  error: null,
  banPenulis: false,
  kategori: "judol",
} as const;

const CONTOH: Contoh[] = [
  { ...sembunyi, menitLalu: 3, teks: "𝐒𝐋𝐎𝐓 𝐆𝐀𝐂𝐎𝐑 hari ini maxwin terus di D E W A 8 8 🔥🔥", nama: "Rezeki Lancar", handle: "@rezekilancar2291", video: 0, alasan: ["promosi_tinggi", "blocklist_kreator"], promosi: 0.99, membahas: 0.04 },
  { ...sembunyi, menitLalu: 11, teks: "yg cari situs aman main di P U L A U 7 7 7 wd cepet bgt bang, cek bio", nama: "Mas Bejo", handle: "@masbejo.official", video: 1, alasan: ["promosi_tinggi"], promosi: 0.97, membahas: 0.06, balasan: true },
  { menitLalu: 19, teks: "kemarin temen ane dapet cuan dari situs sebelah, coba aja siapa tau hoki", nama: "Andi Pratama", handle: "@andipratama", video: 0, alasan: ["promosi_sedang"], promosi: 0.74, membahas: 0.21, status: "menunggu_review", statusYt: null, aksi: "review", aksiKebijakan: "review", mode: "auto", error: null, banPenulis: false, kategori: "judol" },
  { ...sembunyi, menitLalu: 26, teks: "Alhamdulillah dapet JP 5jt dari ＭＡＮＴＵＬ９９ makasih min 🙏", nama: "Siti Rahma", handle: "@sitirahma7781", video: 2, alasan: ["promosi_tinggi"], promosi: 0.98, membahas: 0.03 },
  { ...sembunyi, menitLalu: 44, teks: "mantap bang kontennya 🔥🔥", nama: "ʙᴇʀᴋᴀʜ99 ᴏғғɪᴄɪᴀʟ", handle: "@berkah99official", video: 1, alasan: ["nama_akun_judol", "promosi_tinggi"], promosi: 0.93, membahas: 0.02 },
  { menitLalu: 58, teks: "gacor bener videonya wkwk, auto subscribe", nama: "Dimas", handle: "@dimasnugraha", video: 0, alasan: ["promosi_sedang"], promosi: 0.62, membahas: 0.05, status: "menunggu_review", statusYt: null, aksi: "review", aksiKebijakan: "review", mode: "auto", error: null, banPenulis: false, kategori: "normal" },
  { menitLalu: 75, teks: "Judol emang ngerusak, sepupuku habis 20 juta gara2 slot. Semoga makin banyak yang sadar", nama: "Rina Kartika", handle: "@rinakartika", video: 1, alasan: ["promosi_tinggi_tapi_membahas"], promosi: 0.18, membahas: 0.95, status: "tercatat", statusYt: null, aksi: "biarkan", aksiKebijakan: "biarkan", mode: "auto", error: null, banPenulis: false, kategori: "normal" },
  { ...sembunyi, menitLalu: 96, teks: "B4NG M4IN D1 S1TUS 1N1 4J4 D1J4M1N W1N 🎰 link di profil", nama: "Hoki Terus", handle: "@hokiterus5521", video: 2, alasan: ["promosi_tinggi"], promosi: 0.99, membahas: 0.02, status: "dieksekusi", statusYt: "rejected", aksi: "hapus_ban", aksiKebijakan: "hapus_ban", banPenulis: true },
  { menitLalu: 130, teks: "Resepnya enak banget bu, udah aku coba kemarin buat keluarga 😍", nama: "Dewi Lestari", handle: "@dewilestari", video: 0, alasan: ["di_bawah_ambang"], promosi: 0.01, membahas: 0.01, status: "tercatat", statusYt: null, aksi: "biarkan", aksiKebijakan: "biarkan", mode: "auto", error: null, banPenulis: false, kategori: "normal" },
  { ...sembunyi, menitLalu: 190, teks: "pinjol cepat cair tanpa BI checking, wa 08xx", nama: "Dana Kilat", handle: "@danakilat", video: 1, alasan: ["spam_lain"], promosi: 0.08, membahas: 0.02, kategori: "spam_lain", status: "dipulihkan", statusYt: "published" },
  { menitLalu: 1500, teks: "S̶L̶O̶T̶ ̶G̶A̶C̶O̶R̶ 88 depo 10rb bonus 100% 💸", nama: "Cuan Harian", handle: "@cuanharian", video: 2, alasan: ["promosi_tinggi", "mode_dry_run"], promosi: 0.98, membahas: 0.03, status: "tercatat", statusYt: null, aksi: "biarkan", aksiKebijakan: "hapus", mode: "dry_run", error: null, banPenulis: false, kategori: "judol" },
  { menitLalu: 1620, teks: "yang mau maxwin merapat ke 🅶🅰🅲🅾🆁 🅷🅾🅺🅸", nama: "Maxwin Center", handle: "@maxwincenter", video: 0, alasan: ["promosi_tinggi", "mode_dry_run"], promosi: 0.99, membahas: 0.02, status: "tercatat", statusYt: null, aksi: "biarkan", aksiKebijakan: "hapus", mode: "dry_run", error: null, banPenulis: false, kategori: "judol" },
];

function buatItem(sekarang: number): ItemKeputusan[] {
  return CONTOH.map((c, i) => {
    const waktu = new Date(sekarang - c.menitLalu * MENIT).toISOString();
    const v = VIDEO[c.video]!;
    return {
      id: `00000000-0000-4000-9000-${String(i + 1).padStart(12, "0")}`,
      createdAt: waktu,
      status: c.status,
      statusYt: c.statusYt,
      aksi: c.aksi,
      aksiKebijakan: c.aksiKebijakan,
      mode: c.mode,
      alasan: c.alasan,
      promosi: c.promosi,
      membahas: c.membahas,
      kategori: c.kategori,
      error: c.error,
      banPenulis: c.banPenulis,
      pesan: {
        sumber: "komentar",
        ytId: `Ugdemo${i}`,
        ytParentId: c.balasan ? "Ugdemoinduk" : null,
        ytVideoId: v.id,
        teks: c.teks,
        penulisNama: c.nama,
        penulisHandle: c.handle,
        penulisChannelId: `UCdemo${i}`,
        penulisAvatar: null,
        publishedAt: waktu,
      },
      video: { id: v.id, judul: v.judul },
    };
  });
}

const ID_CEK = {
  sendiri: "00000000-0000-4000-a000-000000000001",
  lain: "00000000-0000-4000-a000-000000000002",
  gagal: "00000000-0000-4000-a000-000000000003",
};

function buatPemeriksaan(sekarang: number): Pemeriksaan[] {
  const waktu = (menit: number) => new Date(sekarang - menit * MENIT).toISOString();
  return [
    {
      id: ID_CEK.lain,
      ytVideoId: "demoLainA01",
      status: "selesai",
      milikSendiri: false,
      judulVideo: "Reaksi Mukbang Pedas Level 10 Bareng Subscriber",
      thumbnailUrl: null,
      komentarDibaca: 300,
      komentarBaru: 300,
      terpotong: true,
      judol: 4,
      review: 2,
      galat: null,
      createdAt: waktu(8),
      selesaiAt: waktu(7),
    },
    {
      id: ID_CEK.sendiri,
      ytVideoId: VIDEO[2]!.id,
      status: "selesai",
      milikSendiri: true,
      judulVideo: VIDEO[2]!.judul,
      thumbnailUrl: null,
      komentarDibaca: 412,
      komentarBaru: 37,
      terpotong: false,
      judol: 3,
      review: 0,
      galat: null,
      createdAt: waktu(42),
      selesaiAt: waktu(41),
    },
    {
      id: ID_CEK.gagal,
      ytVideoId: "demoLainB02",
      status: "gagal",
      milikSendiri: false,
      judulVideo: "Tutorial Edit Video di HP untuk Pemula",
      thumbnailUrl: null,
      komentarDibaca: 0,
      komentarBaru: 0,
      terpotong: false,
      judol: 0,
      review: 0,
      galat: "Komentar dinonaktifkan untuk video ini.",
      createdAt: waktu(1440),
      selesaiAt: waktu(1440),
    },
  ];
}

const LAPORAN_DEMO: Omit<ItemLaporanVideo, "publishedAt">[] = [
  { ytCommentId: "Ugdemolain1", ytParentId: null, penulisNama: "Gacor Setiap Hari", penulisHandle: "@gacorsetiaphari", teks: "info situs 𝐋𝐔𝐌𝐁𝐔𝐒𝟖𝟖 lagi gacor parah, depo 10k bisa wd 2jt 🔥", hasil: "judol", promosi: 0.99, alasan: ["promosi_tinggi"] },
  { ytCommentId: "Ugdemolain2", ytParentId: null, penulisNama: "ʀᴀᴊᴀ ᴍᴀxᴡɪɴ", penulisHandle: "@rajamaxwin77", teks: "pedesnya kayak kekalahan gw kemarin wkwk, untung sekarang main di R A J A 7 7", hasil: "judol", promosi: 0.96, alasan: ["promosi_tinggi", "nama_akun_judol"] },
  { ytCommentId: "Ugdemolain3", ytParentId: "Ugdemolain0", penulisNama: "Bang Hoki", penulisHandle: "@banghoki", teks: "S L O T 💸 link di bio, admin fast respon", hasil: "judol", promosi: 0.98, alasan: ["promosi_tinggi"] },
  { ytCommentId: "Ugdemolain4", ytParentId: null, penulisNama: "Cuan Kilat", penulisHandle: "@cuankilat", teks: "Alhamdulillah JP lagi di ＰＡＲＩＳ７７, makasih rekomendasinya 🙏", hasil: "judol", promosi: 0.97, alasan: ["promosi_tinggi"] },
  { ytCommentId: "Ugdemolain5", ytParentId: null, penulisNama: "Yoga", penulisHandle: "@yogaputra", teks: "ini level pedesnya gacor banget sih, salut sama yang kuat", hasil: "review", promosi: 0.64, alasan: ["promosi_sedang"] },
  { ytCommentId: "Ugdemolain6", ytParentId: null, penulisNama: "Info Cuan", penulisHandle: "@infocuan", teks: "mau penghasilan tambahan? cek profil aku ya kak", hasil: "review", promosi: 0.61, alasan: ["promosi_sedang"] },
];

function cocok(it: ItemKeputusan, f: FilterFeed): boolean {
  switch (f) {
    case "disembunyikan":
      return it.statusYt === "heldForReview" || it.statusYt === "rejected";
    case "dry_run":
      return it.mode === "dry_run" && (it.aksiKebijakan === "hapus" || it.aksiKebijakan === "hapus_ban");
    case "dipulihkan":
      return it.status === "dipulihkan";
    case "gagal":
      return it.status === "gagal";
    case "dibiarkan":
      return it.aksiKebijakan === "biarkan" && it.statusYt === null;
    default:
      return it.aksiKebijakan !== "biarkan" || it.statusYt !== null;
  }
}

export function sumberDemo(): SumberData {
  const sekarang = Date.now();
  const semua = buatItem(sekarang);
  const halaman = <T,>(arr: T[], h: number, n: number) => arr.slice((h - 1) * n, h * n);

  return {
    async daftarChannel(): Promise<ChannelRingkas[]> {
      return [
        {
          id: CHANNEL_DEMO,
          ytChannelId: "UCdemoKopiSenja",
          judul: "Kopi Senja Kitchen",
          handle: "@kopisenjakitchen",
          thumbnailUrl: null,
          status: "active",
          statusPesan: null,
          onboardingSelesai: true,
          pindaiTerakhir: new Date(sekarang - 1.5 * MENIT).toISOString(),
          mode: "auto",
          aktif: true,
        },
      ];
    },
    async pengaturan(channelId): Promise<BarisPengaturan> {
      return {
        channel_id: channelId,
        aktif: true,
        mode: "auto",
        ambang_hapus: 0.9,
        ambang_review: 0.6,
        ambang_membahas: 0.3,
        review_spam_lain: true,
        pantau_komentar: true,
        pantau_live: true,
        auto_ban: false,
        auto_ban_setelah: 3,
        pakai_aturan_bawaan: true,
        updated_at: new Date(sekarang).toISOString(),
      };
    },
    async statistik(_channelId, hari): Promise<StatHari[]> {
      const r = acak(42);
      const hasil: StatHari[] = [];
      for (let i = hari - 1; i >= 0; i--) {
        const tgl = hariIniWib(new Date(sekarang - i * 86_400_000));
        const diperiksa = Math.round(260 + r() * 340 + (i % 7 === 5 ? 380 : 0));
        const disembunyikan = i > 14 ? 0 : Math.round(diperiksa * (0.05 + r() * 0.07));
        const dryRun = i > 14 ? Math.round(diperiksa * (0.05 + r() * 0.06)) : 0;
        hasil.push({
          hari: tgl,
          diperiksa,
          disembunyikan,
          dryRun,
          menungguReview: i === 0 ? 2 : Math.round(r() * 3),
          dipulihkan: r() > 0.8 ? 1 : 0,
        });
      }
      return hasil;
    },
    async keputusan(_c, { filter, halaman: h, perHalaman, video }) {
      const daftar = semua.filter((it) => cocok(it, filter) && (!video || it.pesan.ytVideoId === video));
      return { item: halaman(daftar, h, perHalaman), total: daftar.length, halaman: h, perHalaman };
    },
    async antreanReview(_c, { halaman: h, perHalaman }) {
      const daftar = semua.filter((it) => it.status === "menunggu_review");
      return { item: halaman(daftar, h, perHalaman), total: daftar.length, halaman: h, perHalaman };
    },
    async aturanKata(channelId): Promise<BarisAturanKata[]> {
      const t = new Date(sekarang - 3 * 86_400_000).toISOString();
      return [
        { id: "k1", channel_id: channelId, jenis: "blocklist", cocok: "mengandung", target: "teks", pola: "dewa88", bobot: "kuat", label: null, created_at: t },
        { id: "k2", channel_id: channelId, jenis: "allowlist", cocok: "mengandung", target: "teks", pola: "slot waktu", bobot: "kuat", label: null, created_at: t },
        { id: "k3", channel_id: channelId, jenis: "prafilter", cocok: "regex", target: "penulis", pola: "(gacor|maxwin)\\d*", bobot: "lemah", label: null, created_at: t },
      ];
    },
    async aturanPenulis(channelId): Promise<BarisAturanPenulis[]> {
      const t = new Date(sekarang - 5 * 86_400_000).toISOString();
      return [
        { id: "p1", channel_id: channelId, jenis: "allow", yt_author_channel_id: "UCmoderatorSari", nama: "Bu Sari (moderator)", created_at: t },
        { id: "p2", channel_id: channelId, jenis: "block", yt_author_channel_id: "UCspamDewa", nama: "DEWA88 Official", created_at: t },
      ];
    },
    async daftarPemeriksaan(_c, batas) {
      return buatPemeriksaan(sekarang).slice(0, batas);
    },
    async pemeriksaan(_c, id) {
      return buatPemeriksaan(sekarang).find((p) => p.id === id) ?? null;
    },
    async laporanVideo(_c, checkId) {
      if (checkId !== ID_CEK.lain) return [];
      return LAPORAN_DEMO.map((it, i) => ({ ...it, publishedAt: new Date(sekarang - (90 + i * 300) * MENIT).toISOString() }));
    },
    async judulVideo(_c, ytVideoId) {
      return VIDEO.find((v) => v.id === ytVideoId)?.judul ?? null;
    },
  };
}
