/**
 * Normalisasi teks komentar/live chat sebelum pra-filter dan Jev.
 *
 * Spammer judol menyamarkan kata kunci dengan:
 *  - huruf unicode "fancy" (𝐒𝐋𝐎𝐓, ｓｌｏｔ, Ⓢ🅛🅞🆃, 🇸🇱🇴🇹, ꜱʟᴏᴛ)
 *  - homoglyph Kiril/Yunani (ѕlоt dengan "ѕ" dan "о" Kiril)
 *  - angka/simbol pengganti huruf (g4cor, sl0t, m@xwin)
 *  - spasi, titik, emoji, atau karakter tak terlihat di antara huruf (s.l.o.t, G 🔥A 🔥C 🔥O 🔥R)
 *
 * Fungsi di sini murni (tanpa I/O) supaya mudah dites. Teks asli selalu disimpan
 * terpisah; hasil normalisasi hanya dipakai untuk pencocokan dan sebagai konteks tambahan.
 */

export type JejakNormalisasi =
  | "unicode_fancy"
  | "homoglyph"
  | "diakritik"
  | "karakter_tak_terlihat"
  | "huruf_dipisah"
  | "angka_pengganti_huruf"
  | "emoji";

export interface HasilNormalisasi {
  /** Teks asli, tidak diubah sama sekali. */
  asli: string;
  /** Huruf kecil latin + angka, dipisah satu spasi. Dipakai pra-filter dan dikirim ke Jev. */
  normal: string;
  /** Seperti `normal`, tapi huruf berulang dirapatkan (gacoooor -> gacor). Untuk pencocokan saja. */
  rapat: string;
  /** Penyamaran apa saja yang terdeteksi. Berguna sebagai sinyal dan untuk debug. */
  jejak: JejakNormalisasi[];
}

// --- Peta karakter ---------------------------------------------------------

/** Homoglyph umum (sesudah NFKC + huruf kecil) ke huruf latin. */
const HOMOGLYPH: Record<string, string> = {
  // Kiril
  а: "a", в: "b", е: "e", ё: "e", к: "k", м: "m", н: "h", о: "o", р: "p", с: "c",
  т: "t", у: "y", х: "x", ѕ: "s", і: "i", ї: "i", ј: "j", ԁ: "d", ԛ: "q", ԝ: "w",
  г: "r", п: "n", л: "n", ь: "b", ү: "y", һ: "h", ɡ: "g",
  // Yunani
  α: "a", β: "b", ε: "e", η: "n", ι: "i", κ: "k", ν: "v", ο: "o", ρ: "p", τ: "t",
  υ: "u", χ: "x", ω: "w", γ: "y", μ: "u", ς: "s", σ: "o", δ: "d", λ: "l",
  // Huruf kapital kecil (small caps) dan lain-lain yang tidak diurai NFKC
  ᴀ: "a", ʙ: "b", ᴄ: "c", ᴅ: "d", ᴇ: "e", ꜰ: "f", ɢ: "g", ʜ: "h", ɪ: "i", ᴊ: "j",
  ᴋ: "k", ʟ: "l", ᴍ: "m", ɴ: "n", ᴏ: "o", ᴘ: "p", ǫ: "q", ʀ: "r", ꜱ: "s", ᴛ: "t",
  ᴜ: "u", ᴠ: "v", ᴡ: "w", ʏ: "y", ᴢ: "z",
  // Huruf latin "mirip" lainnya
  ı: "i", ł: "l", ø: "o", đ: "d", ħ: "h", ŧ: "t", ƅ: "b", ɑ: "a", ɛ: "e", ɩ: "i",
  ʋ: "v", ⱳ: "w", ɐ: "a", ǝ: "e", ɯ: "m", ɹ: "r", ʇ: "t", ʌ: "v", ʍ: "w", ʎ: "y",
};

/**
 * Blok emoji huruf yang tidak punya dekomposisi NFKC:
 * 🅐-🅩 (negative circled), 🅰-🆉 (negative squared), 🇦-🇿 (regional indicator).
 */
const BLOK_HURUF_EMOJI: Array<[number, number]> = [
  [0x1f150, 0x1f169],
  [0x1f170, 0x1f189],
  [0x1f1e6, 0x1f1ff],
];

/** Angka/simbol yang sering dipakai menggantikan huruf. Hanya diterapkan di dalam kata. */
const LEET: Record<string, string> = {
  "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "6": "g", "7": "t", "8": "b", "9": "g",
  "@": "a", $: "s", "!": "i", "|": "l", "€": "e", "£": "l", "¡": "i",
};

const TAK_TERLIHAT = /[­͏؜ᅟᅠ឴឵᠎​-‏‪-‮⁠-⁯ㅤ︀-️﻿ﾠ]|\u{e0001}|[\u{e0020}-\u{e007f}]|[\u{e0100}-\u{e01ef}]/gu;
const EMOJI = /\p{Extended_Pictographic}/u;
const TANDA_DIAKRITIK = /\p{M}+/gu;

function petakanHurufEmoji(ch: string): string | null {
  const cp = ch.codePointAt(0)!;
  for (const [awal, akhir] of BLOK_HURUF_EMOJI) {
    if (cp >= awal && cp <= akhir) return String.fromCharCode(97 + (cp - awal));
  }
  return null;
}

function apakahHuruf(ch: string | undefined): boolean {
  return ch !== undefined && /\p{L}/u.test(ch);
}

/**
 * Ganti angka/simbol pengganti huruf, hanya bila diapit huruf atau di awal kata
 * sebelum huruf (g4cor, sl0t, m@xwin, 4kun). Deretan angka di ujung kata
 * (gacor88, dewa777) sengaja dibiarkan karena angka itu sendiri sinyal judol.
 */
function gantiLeet(kata: string): { hasil: string; berubah: boolean } {
  const ch = Array.from(kata);
  let berubah = false;
  for (let i = 0; i < ch.length; i++) {
    const c = ch[i]!;
    const ganti = LEET[c];
    if (!ganti) continue;
    const kiriHuruf = apakahHuruf(ch[i - 1]);
    const kananHuruf = apakahHuruf(ch[i + 1]);
    const diApit = kiriHuruf && kananHuruf;
    const diAwal = i === 0 && kananHuruf && apakahHuruf(ch[i + 2]);
    if (diApit || diAwal) {
      ch[i] = ganti;
      berubah = true;
    }
  }
  return { hasil: ch.join(""), berubah };
}

/**
 * Rapatkan deretan >= 3 token satu karakter: "s l o t" -> "slot", "g a c o r 8 8" -> "gacor88".
 * Deretan pendek ("di a") dibiarkan agar teks normal tidak rusak.
 */
function rapatkanHurufDipisah(token: string[]): { hasil: string[]; berubah: boolean } {
  const hasil: string[] = [];
  let berubah = false;
  let i = 0;
  while (i < token.length) {
    if (Array.from(token[i]!).length === 1) {
      let j = i;
      while (j < token.length && Array.from(token[j]!).length === 1) j++;
      if (j - i >= 3) {
        hasil.push(token.slice(i, j).join(""));
        berubah = true;
      } else {
        hasil.push(...token.slice(i, j));
      }
      i = j;
    } else {
      hasil.push(token[i]!);
      i++;
    }
  }
  return { hasil, berubah };
}

/** Pisahkan huruf kapital fancy per karakter, lalu petakan. */
function petakanKarakter(teks: string, jejak: Set<JejakNormalisasi>): string {
  let keluar = "";
  for (const ch of teks) {
    const emojiHuruf = petakanHurufEmoji(ch);
    if (emojiHuruf) {
      keluar += emojiHuruf;
      jejak.add("unicode_fancy");
      continue;
    }
    const nfkc = ch.normalize("NFKC");
    if (nfkc !== ch && /[\p{L}\p{N}]/u.test(nfkc) && !/^[A-Za-z0-9]$/.test(ch)) {
      // Contoh: 𝐒 -> S, ｓ -> s, Ⓢ -> S, ᴳ -> G
      jejak.add("unicode_fancy");
    }
    keluar += nfkc;
  }
  return keluar;
}

export function normalisasi(asli: string): HasilNormalisasi {
  const jejak = new Set<JejakNormalisasi>();

  // 1. Karakter tak terlihat (zero-width, variation selector, tag, dll.)
  let t = asli.replace(TAK_TERLIHAT, () => {
    jejak.add("karakter_tak_terlihat");
    return "";
  });

  // 2. Unicode fancy -> latin (NFKC + blok emoji huruf)
  t = petakanKarakter(t, jejak);

  // 3. Huruf kecil + homoglyph
  t = t.toLowerCase();
  let tanpaHomoglyph = "";
  for (const ch of t) {
    const g = HOMOGLYPH[ch];
    if (g) {
      jejak.add("homoglyph");
      tanpaHomoglyph += g;
    } else {
      tanpaHomoglyph += ch;
    }
  }
  t = tanpaHomoglyph;

  // 4. Diakritik (termasuk teks "zalgo")
  const tanpaDiakritik = t.normalize("NFD").replace(TANDA_DIAKRITIK, "").normalize("NFC");
  if (tanpaDiakritik !== t) jejak.add("diakritik");
  t = tanpaDiakritik;

  // 5. Pecah jadi token. Simbol leet (@ $ ! | €) tetap ikut token agar bisa diganti.
  //    Emoji dan tanda baca lain menjadi pemisah.
  if (EMOJI.test(t)) jejak.add("emoji");
  const mentah = t
    .split(/[^\p{L}\p{N}@$!|€£¡]+/u)
    .flatMap((tok) => tok.split(/(?<=\p{L})[!|](?=\s|$)/u)) // "slot!" -> "slot"
    .filter((tok) => tok.length > 0);

  // 6. Rapatkan huruf yang dipisah, lalu ganti angka pengganti huruf
  const { hasil: dirapatkan, berubah: dipisah } = rapatkanHurufDipisah(mentah);
  if (dipisah) jejak.add("huruf_dipisah");

  const akhir = dirapatkan.map((tok) => {
    const { hasil, berubah } = gantiLeet(tok);
    if (berubah) jejak.add("angka_pengganti_huruf");
    // Simbol leet yang tersisa (tidak di dalam kata) dibuang
    return hasil.replace(/[@$!|€£¡]/g, "");
  }).filter((tok) => tok.length > 0);

  const normal = akhir.join(" ");
  const rapat = normal.replace(/(\p{L})\1+/gu, "$1");

  return { asli, normal, rapat, jejak: [...jejak] };
}
