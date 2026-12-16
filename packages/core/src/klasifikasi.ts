/**
 * Menyusun state + pertanyaan Jev untuk satu pesan, lalu membaca jawabannya.
 *
 * Desain pertanyaan mengikuti panduan TypeSafe:
 *  - state berupa objek JSON bernama, pertanyaan merujuk field dengan path ber-backtick;
 *  - satu penilaian sempit per pertanyaan, semua dikirim dalam satu request (dievaluasi paralel);
 *  - ID pertanyaan tidak dikirim ke model, jadi kalimat pertanyaan harus lengkap;
 *  - kebijakan (ambang, aksi) ada di kode, bukan di pertanyaan.
 */
import type { KlienJev, Pertanyaan, ResponsJev } from "./jev.js";
import type { HasilNormalisasi } from "./normalize.js";
import type { TandaPrafilter } from "./prefilter.js";

export type JenisPesan = "komentar" | "live_chat";
export type Kategori = "judol" | "spam_lain" | "normal";
export const KATEGORI: Kategori[] = ["judol", "spam_lain", "normal"];

export interface PesanMasuk {
  jenis: JenisPesan;
  teks: string;
  penulis: { namaTampilan: string; handle?: string | null };
  judulVideo?: string | null;
}

export interface VarianPertanyaan {
  /** Bahasa kalimat pertanyaan. Default "id". */
  bahasa: "id" | "en";
  /** Sertakan `criteria` true/false pada Noul. Default true. */
  pakaiKriteria: boolean;
  /** Sertakan tanda pra-filter di state sebagai petunjuk. Default false (menghindari bias). */
  sertakanTanda: boolean;
  /** Tambahkan Noul `nama_akun_promosi` khusus nama penulis. Default true. */
  tanyaNamaAkun: boolean;
}

export const VARIAN_BAWAAN: VarianPertanyaan = {
  bahasa: "id",
  pakaiKriteria: true,
  sertakanTanda: false,
  tanyaNamaAkun: true,
};

export function bangunState(
  pesan: PesanMasuk,
  teksNormal: HasilNormalisasi,
  penulisNormal: HasilNormalisasi,
  tanda: TandaPrafilter[],
  varian: VarianPertanyaan = VARIAN_BAWAAN,
): Record<string, unknown> {
  const state: Record<string, unknown> = {
    platform: "YouTube",
    jenis: pesan.jenis === "live_chat" ? "pesan live chat" : "komentar video",
    judul_video: pesan.judulVideo ?? null,
    penulis: {
      nama_tampilan: pesan.penulis.namaTampilan,
      handle: pesan.penulis.handle ?? null,
      nama_dinormalisasi: penulisNormal.normal,
    },
    pesan: {
      teks_asli: pesan.teks,
      teks_dinormalisasi: teksNormal.normal,
    },
  };
  if (varian.sertakanTanda && tanda.length > 0) {
    state.tanda_prafilter = tanda.map((t) => t.label);
  }
  return state;
}

const TEKS = {
  id: {
    promosi: "Apakah `pesan` atau nama akun di `penulis` mempromosikan, mengiklankan, atau mengarahkan orang ke judi online (slot, togel, kasino, situs taruhan)?",
    promosiYa: "Mengajak orang main atau daftar, memuji situs/akun judi (gacor, maxwin, pasti JP), menyuruh cek profil/bio/link, menyebut nama situs judi sebagai rekomendasi, atau nama akun penulis memuat nama situs judi.",
    promosiTidak: "Tidak mengarahkan orang ke judi online: komentar biasa, pertanyaan, kritik, peringatan, laporan, berita, atau candaan yang tidak mempromosikan situs atau akun judi.",
    membahas: "Apakah `pesan` membahas, mengkritik, memperingatkan, atau melaporkan judi online tanpa mempromosikannya?",
    membahasYa: "Menyebut judi online untuk mengkritik, mengingatkan bahayanya, melaporkan spam judol, membahas berita atau kebijakan, atau bercerita dampak buruknya.",
    membahasTidak: "Tidak menyinggung judi online sama sekali, atau justru mempromosikannya.",
    kategori: "Termasuk jenis apa `pesan` ini, dengan memperhatikan juga nama akun di `penulis`?",
    judol: "Promosi judi online: slot, togel, kasino, situs taruhan, ajakan cek profil atau link situs judi.",
    spamLain: "Spam atau penipuan selain judi: pinjol, investasi bodong, jual followers, giveaway palsu, bot, atau tautan mencurigakan.",
    normal: "Komentar wajar dari penonton, termasuk kritik, diskusi, atau berita tentang judi online yang tidak mempromosikannya.",
    namaAkun: "Apakah nama tampilan atau handle di `penulis` memuat nama situs judi online atau kata promosi judi (misalnya gacor, slot, maxwin, toto, atau nama dengan 77, 88, 777, 303)?",
  },
  en: {
    promosi: "Does `pesan` (an Indonesian YouTube message) or the account name in `penulis` promote, advertise, or direct people to online gambling (slots, lottery/togel, casino, betting sites)?",
    promosiYa: "Invites people to play or sign up, praises a gambling site/account (gacor, maxwin, sure jackpot), tells people to check the profile/bio/link, names a gambling site as a recommendation, or the author's account name contains a gambling site name.",
    promosiTidak: "Does not direct anyone to online gambling: ordinary comments, questions, criticism, warnings, reports, news, or jokes that do not promote a gambling site or account.",
    membahas: "Does `pesan` discuss, criticise, warn about, or report online gambling (judol) without promoting it?",
    membahasYa: "Mentions online gambling to criticise it, warn about its harm, report judol spam, discuss news or policy, or tell about its negative impact.",
    membahasTidak: "Does not mention online gambling at all, or promotes it.",
    kategori: "What kind of message is `pesan`, also considering the account name in `penulis`?",
    judol: "Online gambling promotion: slots, togel, casino, betting sites, invitations to check a gambling profile or link.",
    spamLain: "Spam or scams other than gambling: illegal loans (pinjol), fake investments, selling followers, fake giveaways, bots, or suspicious links.",
    normal: "A normal viewer comment, including criticism, discussion, or news about online gambling that does not promote it.",
    namaAkun: "Does the display name or handle in `penulis` contain an online gambling site name or gambling promotion word (e.g. gacor, slot, maxwin, toto, or a name with 77, 88, 777, 303)?",
  },
} as const;

export function bangunPertanyaan(varian: VarianPertanyaan = VARIAN_BAWAAN): Record<string, Pertanyaan> {
  const t = TEKS[varian.bahasa];
  const q: Record<string, Pertanyaan> = {
    promosi_judol: {
      type: "noul",
      instructions: t.promosi,
      ...(varian.pakaiKriteria ? { criteria: { true: t.promosiYa, false: t.promosiTidak } } : {}),
    },
    membahas_judol: {
      type: "noul",
      instructions: t.membahas,
      ...(varian.pakaiKriteria ? { criteria: { true: t.membahasYa, false: t.membahasTidak } } : {}),
    },
    kategori: {
      type: "choice",
      instructions: t.kategori,
      criteria: { judol: t.judol, spam_lain: t.spamLain, normal: t.normal },
    },
  };
  if (varian.tanyaNamaAkun) {
    q.nama_akun_promosi = { type: "noul", instructions: t.namaAkun };
  }
  return q;
}

export interface SkorJev {
  model: string;
  promosi: number;
  membahas: number;
  kategori: Kategori;
  kategoriProb: Record<Kategori, number>;
  namaAkun: number | null;
  usage: ResponsJev["usage"];
  /** Jawaban mentah, disimpan utuh di tabel decisions. */
  mentah: ResponsJev["answers"];
}

export function bacaJawaban(r: ResponsJev): SkorJev {
  const a = r.answers;
  const noul = (id: string): number | null => {
    const x = a[id];
    return x && x.type === "noul" ? x.noul : null;
  };
  const kat = a.kategori;
  if (!kat || kat.type !== "choice") throw new Error("Jawaban kategori tidak ada");
  const promosi = noul("promosi_judol");
  const membahas = noul("membahas_judol");
  if (promosi === null || membahas === null) throw new Error("Jawaban noul tidak lengkap");
  return {
    model: r.model,
    promosi,
    membahas,
    kategori: (KATEGORI.includes(kat.choice as Kategori) ? kat.choice : "normal") as Kategori,
    kategoriProb: {
      judol: kat.probabilities.judol ?? 0,
      spam_lain: kat.probabilities.spam_lain ?? 0,
      normal: kat.probabilities.normal ?? 0,
    },
    namaAkun: noul("nama_akun_promosi"),
    usage: r.usage,
    mentah: a,
  };
}

export async function klasifikasi(
  klien: KlienJev,
  pesan: PesanMasuk,
  teksNormal: HasilNormalisasi,
  penulisNormal: HasilNormalisasi,
  tanda: TandaPrafilter[],
  varian: VarianPertanyaan = VARIAN_BAWAAN,
): Promise<SkorJev> {
  const r = await klien.tanya(bangunState(pesan, teksNormal, penulisNormal, tanda, varian), bangunPertanyaan(varian));
  return bacaJawaban(r);
}
