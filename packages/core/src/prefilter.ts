/**
 * Pra-filter murah di kode, dijalankan sebelum Jev.
 *
 * Pra-filter HANYA menandai. Keputusan akhir tetap dari Jev + kebijakan, dengan
 * satu pengecualian: aturan blocklist yang dimasukkan kreator sendiri langsung
 * memutus "hapus" tanpa memanggil Jev (lihat kebijakan.ts).
 */
import { z } from "zod";
import { normalisasi, type HasilNormalisasi } from "./normalize.js";

export const AturanKataSchema = z.object({
  id: z.string().optional(),
  /** prafilter = hanya menandai; blocklist = hapus langsung; allowlist = abaikan tanda yang cocok */
  jenis: z.enum(["prafilter", "blocklist", "allowlist"]),
  /** persis = kata/frasa utuh (setelah dinormalisasi); mengandung = substring; regex = ekspresi reguler */
  cocok: z.enum(["persis", "mengandung", "regex"]),
  /** teks = isi pesan; penulis = nama tampilan atau handle */
  target: z.enum(["teks", "penulis"]),
  pola: z.string().min(1).max(200),
  /** Bobot sinyal untuk pra-filter: kuat (hampir pasti judol) atau lemah (kata umum yang juga dipakai normal). */
  bobot: z.enum(["kuat", "lemah"]).default("lemah"),
  label: z.string().optional(),
});
export type AturanKata = z.infer<typeof AturanKataSchema>;
export type AturanKataInput = z.input<typeof AturanKataSchema>;

export interface TandaPrafilter {
  label: string;
  jenis: AturanKata["jenis"];
  target: AturanKata["target"];
  bobot: AturanKata["bobot"];
  cuplikan: string;
  aturanId?: string;
}

export interface HasilPrafilter {
  tanda: TandaPrafilter[];
  /** Ada aturan blocklist kreator yang cocok (memutus "hapus" tanpa Jev). */
  kenaBlocklist: boolean;
  /** Jumlah tanda berbobot kuat yang tidak di-allowlist. */
  skorKuat: number;
  skorLemah: number;
}

/**
 * Aturan bawaan. Kreator bisa menambah, menonaktifkan, atau menimpa lewat pengaturan.
 * Kata seperti "slot", "pulau", "dewa" berbobot lemah karena juga dipakai di
 * percakapan biasa ("slot waktu", "Pulau Dewata", "dewa banget").
 */
export const ATURAN_BAWAAN: AturanKataInput[] = [
  // Kata kunci kuat
  ...["gacor", "maxwin", "max win", "scatter", "jackpot", "togel", "toto", "slot88", "rtp live", "bonus new member",
    "link alternatif", "deposit pulsa", "depo", "wd lancar", "anti rungkad", "zeus", "olympus", "mahjong ways",
    "situs judi", "judi online", "pragmatic"].map(
    (pola): AturanKataInput => ({ jenis: "prafilter", cocok: "persis", target: "teks", pola, bobot: "kuat", label: `kata:${pola}` }),
  ),
  // Kata kunci lemah
  ...["slot", "pulau", "dewa", "jp", "wd", "hoki", "cuan", "menang", "rtp", "bet", "casino", "kasino", "spin"].map(
    (pola): AturanKataInput => ({ jenis: "prafilter", cocok: "persis", target: "teks", pola, bobot: "lemah", label: `kata:${pola}` }),
  ),
  // Ajakan ke profil/bio
  ...["cek profil", "cek prof", "cek bio", "link di bio", "link bio", "klik profil", "liat profil", "lihat profil",
    "mampir profil", "kunjungi profil", "ada di bio", "di profil aku", "di profil saya"].map(
    (pola): AturanKataInput => ({ jenis: "prafilter", cocok: "persis", target: "teks", pola, bobot: "kuat", label: "ajakan_profil" }),
  ),
  // Nama situs: kata + angka/akhiran khas (dewa777, pulauwin88, maxjp303, gacorbet)
  {
    jenis: "prafilter", cocok: "regex", target: "teks", bobot: "kuat", label: "pola_nama_situs",
    pola: "\\b[a-z]{3,}(?:77|88|777|888|99|303|4d|138|168|234|win|bet|jp|slot|toto|gacor|hoki|play)\\d*\\b",
  },
  {
    jenis: "prafilter", cocok: "regex", target: "penulis", bobot: "kuat", label: "penulis_nama_situs",
    pola: "[a-z]{3,}(?:77|88|777|888|99|303|4d|138|168|234|win|bet|jp|slot|toto|gacor|hoki)",
  },
  {
    jenis: "prafilter", cocok: "regex", target: "penulis", bobot: "kuat", label: "penulis_kata_judol",
    pola: "(?:gacor|maxwin|slot|togel|scatter|jackpot|toto\\d)",
  },
  // Angka khas yang berdiri sendiri
  { jenis: "prafilter", cocok: "regex", target: "teks", bobot: "lemah", label: "angka_khas", pola: "\\b(?:77|88|777|888|303|4d)\\b" },
];

const URL_DOMAIN = /\b[a-z0-9][a-z0-9-]{1,40}\.(?:com|net|org|xyz|vip|io|id|link|site|online|top|me|cc|pro|live|club|bet|win|asia|store|fun|icu)\b/i;
const URL_PENDEK = /\b(?:bit\.ly|s\.id|t\.ly|tinyurl\.com|linktr\.ee|cutt\.ly|wa\.me)\/\S+/i;

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Pola "persis": kata/frasa utuh. Spasi di pola boleh cocok dengan spasi atau tanpa spasi. */
function regexPersis(polaNormal: string): RegExp {
  const bagian = polaNormal.split(" ").map(escapeRegex).join(" ?");
  return new RegExp(`(?:^|\\s)${bagian}(?=\\s|$)`, "u");
}

interface TeksTarget {
  teks: HasilNormalisasi;
  penulis: HasilNormalisasi;
}

function cocokkan(aturan: AturanKata, t: TeksTarget): string | null {
  const sumber = aturan.target === "teks" ? t.teks : t.penulis;
  const kandidat = [sumber.normal, sumber.rapat, sumber.normal.replace(/ /g, "")];
  if (aturan.cocok === "regex") {
    let re: RegExp;
    try {
      re = new RegExp(aturan.pola, "iu");
    } catch {
      return null; // regex rusak dari kreator: abaikan, divalidasi lagi di UI
    }
    for (const k of [...kandidat, sumber.asli]) {
      const m = k.match(re);
      if (m) return m[0];
    }
    return null;
  }
  const pola = normalisasi(aturan.pola).normal;
  if (!pola) return null;
  if (aturan.cocok === "mengandung") {
    for (const k of kandidat) if (k.includes(pola)) return pola;
    return null;
  }
  const re = regexPersis(pola);
  for (const k of kandidat.slice(0, 2)) {
    const m = k.match(re);
    if (m) return m[0].trim();
  }
  return null;
}

export interface MasukanPrafilter {
  teks: string | HasilNormalisasi;
  /** Nama tampilan dan handle penulis, digabung. */
  penulis: string | HasilNormalisasi;
  /** Aturan kreator. Bila `pakaiBawaan` true (default), aturan bawaan ikut dipakai. */
  aturan?: AturanKataInput[];
  pakaiBawaan?: boolean;
}

export function prafilter(m: MasukanPrafilter): HasilPrafilter {
  const teks = typeof m.teks === "string" ? normalisasi(m.teks) : m.teks;
  const penulis = typeof m.penulis === "string" ? normalisasi(m.penulis) : m.penulis;
  const semua = [...(m.pakaiBawaan === false ? [] : ATURAN_BAWAAN), ...(m.aturan ?? [])].map((a) =>
    AturanKataSchema.parse(a),
  );

  const allowTeks = semua.filter((a) => a.jenis === "allowlist");
  const allowCocok = allowTeks
    .map((a) => cocokkan(a, { teks, penulis }))
    .filter((x): x is string => x !== null);

  const tanda: TandaPrafilter[] = [];
  let kenaBlocklist = false;

  for (const a of semua) {
    if (a.jenis === "allowlist") continue;
    const cuplikan = cocokkan(a, { teks, penulis });
    if (cuplikan === null) continue;
    // Tanda pra-filter yang tertutup frasa allowlist kreator diabaikan.
    // Contoh: allowlist "slot waktu" meredam tanda "slot". Blocklist tidak bisa diredam.
    if (a.jenis === "prafilter" && allowCocok.some((frasa) => frasa.includes(cuplikan))) continue;
    if (a.jenis === "blocklist") kenaBlocklist = true;
    tanda.push({
      label: a.label ?? `${a.jenis}:${a.pola}`,
      jenis: a.jenis,
      target: a.target,
      bobot: a.jenis === "blocklist" ? "kuat" : a.bobot,
      cuplikan,
      aturanId: a.id,
    });
  }

  const urlAsli = teks.asli.match(URL_PENDEK) ?? teks.asli.match(URL_DOMAIN);
  if (urlAsli) tanda.push({ label: "tautan", jenis: "prafilter", target: "teks", bobot: "lemah", cuplikan: urlAsli[0] });

  // Penyamaran itu sendiri adalah sinyal: orang biasa jarang menulis 𝐒𝐋𝐎𝐓.
  if (teks.jejak.some((j) => j === "unicode_fancy" || j === "homoglyph" || j === "huruf_dipisah")) {
    tanda.push({ label: "penyamaran_teks", jenis: "prafilter", target: "teks", bobot: "lemah", cuplikan: teks.jejak.join(",") });
  }

  // Satu label cukup sekali
  const unik = new Map<string, TandaPrafilter>();
  for (const t of tanda) {
    const kunci = `${t.label}|${t.target}|${t.cuplikan}`;
    if (!unik.has(kunci)) unik.set(kunci, t);
  }
  const hasil = [...unik.values()];
  return {
    tanda: hasil,
    kenaBlocklist,
    skorKuat: hasil.filter((t) => t.bobot === "kuat").length,
    skorLemah: hasil.filter((t) => t.bobot === "lemah").length,
  };
}
