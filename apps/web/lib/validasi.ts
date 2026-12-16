import { z } from "zod";

/** Skema masukan dari form/server action. Semua masukan pengguna lewat sini sebelum ke database. */

export const UuidSchema = z.string().uuid();

export const AksiPenggunaSchema = z.enum(["setujui", "hapus", "hapus_ban", "pulihkan", "ban"]);

export const AjukanAksiSchema = z.object({
  ids: z.array(UuidSchema).min(1, "Pilih minimal satu komentar").max(500, "Maksimal 500 komentar sekaligus"),
  aksi: AksiPenggunaSchema,
});

const ambang = z.coerce.number().min(0).max(1);

export const PengaturanSchema = z
  .object({
    aktif: z.boolean(),
    mode: z.enum(["auto", "review", "dry_run"]),
    ambang_hapus: ambang.refine((v) => v >= 0.5, "Ambang hapus minimal 50%"),
    ambang_review: ambang,
    ambang_membahas: ambang,
    review_spam_lain: z.boolean(),
    pantau_komentar: z.boolean(),
    pantau_live: z.boolean(),
    auto_ban: z.boolean(),
    auto_ban_setelah: z.coerce.number().int().min(1).max(50),
    pakai_aturan_bawaan: z.boolean(),
  })
  .refine((p) => p.ambang_review <= p.ambang_hapus, {
    message: "Ambang review tidak boleh lebih tinggi dari ambang hapus",
    path: ["ambang_review"],
  });
export type MasukanPengaturan = z.infer<typeof PengaturanSchema>;

export const OnboardingSchema = z
  .object({
    mode: z.enum(["auto", "review", "dry_run"]),
    ambang_hapus: ambang.refine((v) => v >= 0.5),
    ambang_review: ambang,
  })
  .refine((p) => p.ambang_review <= p.ambang_hapus, { message: "Ambang review harus di bawah ambang hapus" });

/**
 * Tolak regex yang mudah memicu backtracking berlebihan (ReDoS), mis. (a+)+ atau (\w*)*.
 * Pemeriksaan sederhana, bukan bukti aman: panjang pola juga dibatasi.
 */
export function regexBerisiko(pola: string): boolean {
  return /\((?:[^()\\]|\\.)*[+*](?:[^()\\]|\\.)*\)\s*[+*{]/.test(pola) || /(\.\*){3,}/.test(pola);
}

export const AturanKataSchema = z
  .object({
    jenis: z.enum(["blocklist", "allowlist", "prafilter"]),
    cocok: z.enum(["persis", "mengandung", "regex"]),
    target: z.enum(["teks", "penulis"]),
    pola: z
      .string()
      .trim()
      .min(1, "Isi kata atau pola")
      .max(200, "Maksimal 200 karakter"),
  })
  .superRefine((a, ctx) => {
    if (a.cocok !== "regex") return;
    if (a.pola.length > 120) {
      ctx.addIssue({ code: "custom", path: ["pola"], message: "Regex maksimal 120 karakter" });
      return;
    }
    try {
      new RegExp(a.pola, "iu");
    } catch {
      ctx.addIssue({ code: "custom", path: ["pola"], message: "Regex tidak valid" });
      return;
    }
    if (regexBerisiko(a.pola)) {
      ctx.addIssue({
        code: "custom",
        path: ["pola"],
        message: "Regex ini berisiko lambat (kuantifier bersarang). Sederhanakan polanya.",
      });
    }
  });

/** "UC..." (24 karakter) atau URL youtube.com/channel/UC... → ID channel; selain itu dianggap nama tampilan. */
export function uraiPenulis(masukan: string): { yt_author_channel_id: string | null; nama: string | null } {
  const t = masukan.trim();
  const m = /(?:youtube\.com\/channel\/)?(UC[A-Za-z0-9_-]{22})\b/.exec(t);
  if (m) return { yt_author_channel_id: m[1]!, nama: null };
  return { yt_author_channel_id: null, nama: t };
}

export const AturanPenulisSchema = z.object({
  jenis: z.enum(["allow", "block"]),
  nilai: z.string().trim().min(1, "Isi ID channel atau nama").max(200),
  catatan: z.string().trim().max(200).optional(),
});

/** ID video YouTube: 11 karakter huruf, angka, "-" atau "_". */
export const POLA_ID_VIDEO = /^[A-Za-z0-9_-]{11}$/;

const HOST_YOUTUBE = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
]);

/**
 * Ambil ID video dari tautan YouTube atau ID mentah. Mendukung youtube.com/watch?v=,
 * youtu.be/, /shorts/, /live/, /embed/, /v/ (juga m.youtube.com dan tanpa "https://").
 * Selain itu null.
 */
export function uraiVideoId(masukan: string): string | null {
  const t = masukan.trim();
  if (POLA_ID_VIDEO.test(t)) return t;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.toLowerCase();
  let id: string | null | undefined;
  if (host === "youtu.be" || host === "www.youtu.be") {
    id = url.pathname.split("/")[1];
  } else if (HOST_YOUTUBE.has(host)) {
    if (url.pathname === "/watch" || url.pathname === "/watch/") id = url.searchParams.get("v");
    else id = /^\/(?:shorts|live|embed|v)\/([^/]+)/.exec(url.pathname)?.[1];
  }
  return id && POLA_ID_VIDEO.test(id) ? id : null;
}

export const TautanVideoSchema = z
  .string()
  .trim()
  .min(1, "Tempel tautan video YouTube")
  .max(300, "Tautan terlalu panjang")
  .transform((t, ctx) => {
    const id = uraiVideoId(t);
    if (!id) {
      ctx.addIssue({
        code: "custom",
        message: "Tautan tidak dikenali. Contoh: https://www.youtube.com/watch?v=XXXXXXXXXXX atau https://youtu.be/XXXXXXXXXXX",
      });
      return z.NEVER;
    }
    return id;
  });

/** Jalur lanjutan setelah login: hanya jalur relatif di aplikasi ini. */
export function jalurAman(lanjut: string | null | undefined, cadangan = "/dasbor"): string {
  if (!lanjut || !lanjut.startsWith("/") || lanjut.startsWith("//") || lanjut.startsWith("/\\")) return cadangan;
  return lanjut;
}
