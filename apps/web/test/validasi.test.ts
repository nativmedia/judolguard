import { describe, expect, it } from "vitest";
import {
  AjukanAksiSchema,
  AturanKataSchema,
  OnboardingSchema,
  PengaturanSchema,
  jalurAman,
  regexBerisiko,
  uraiPenulis,
} from "../lib/validasi";

const ID = "3f1c2b8e-6d1a-4c55-9b7e-2a8f0c4d9e11";

const PENGATURAN = {
  aktif: true,
  mode: "auto",
  ambang_hapus: 0.9,
  ambang_review: 0.6,
  ambang_membahas: 0.3,
  review_spam_lain: false,
  pantau_komentar: true,
  pantau_live: true,
  auto_ban: false,
  auto_ban_setelah: 3,
  pakai_aturan_bawaan: true,
};

describe("validasi masukan web", () => {
  it("aksi: hanya uuid, aksi dikenal, maksimal 500", () => {
    expect(AjukanAksiSchema.safeParse({ ids: [ID], aksi: "pulihkan" }).success).toBe(true);
    expect(AjukanAksiSchema.safeParse({ ids: [ID], aksi: "hapus_semua" }).success).toBe(false);
    expect(AjukanAksiSchema.safeParse({ ids: ["1; drop table"], aksi: "hapus" }).success).toBe(false);
    expect(AjukanAksiSchema.safeParse({ ids: [], aksi: "hapus" }).success).toBe(false);
    expect(AjukanAksiSchema.safeParse({ ids: Array(501).fill(ID), aksi: "hapus" }).success).toBe(false);
  });

  it("pengaturan: ambang review tidak boleh di atas ambang hapus, ambang hapus minimal 50%", () => {
    expect(PengaturanSchema.safeParse(PENGATURAN).success).toBe(true);
    expect(PengaturanSchema.safeParse({ ...PENGATURAN, ambang_review: 0.95 }).success).toBe(false);
    expect(PengaturanSchema.safeParse({ ...PENGATURAN, ambang_hapus: 0.4, ambang_review: 0.3 }).success).toBe(false);
    expect(PengaturanSchema.safeParse({ ...PENGATURAN, auto_ban_setelah: 0 }).success).toBe(false);
    expect(PengaturanSchema.safeParse({ ...PENGATURAN, mode: "hapus_semua" }).success).toBe(false);
    // Kolom tambahan (mis. channel_id) dibuang, tidak ikut ke update.
    const r = PengaturanSchema.parse({ ...PENGATURAN, channel_id: ID, role: "admin" });
    expect(r).not.toHaveProperty("channel_id");
    expect(r).not.toHaveProperty("role");
  });

  it("onboarding: preset valid", () => {
    expect(OnboardingSchema.safeParse({ mode: "dry_run", ambang_hapus: 0.9, ambang_review: 0.6 }).success).toBe(true);
    expect(OnboardingSchema.safeParse({ mode: "dry_run", ambang_hapus: 0.6, ambang_review: 0.9 }).success).toBe(false);
  });

  it("aturan kata: regex rusak atau berisiko ditolak", () => {
    expect(AturanKataSchema.safeParse({ jenis: "blocklist", cocok: "mengandung", target: "teks", pola: " dewa88 " }).data?.pola).toBe("dewa88");
    expect(AturanKataSchema.safeParse({ jenis: "prafilter", cocok: "regex", target: "teks", pola: "gacor\\d+" }).success).toBe(true);
    expect(AturanKataSchema.safeParse({ jenis: "prafilter", cocok: "regex", target: "teks", pola: "gacor(" }).success).toBe(false);
    expect(AturanKataSchema.safeParse({ jenis: "prafilter", cocok: "regex", target: "teks", pola: "(a+)+$" }).success).toBe(false);
    expect(AturanKataSchema.safeParse({ jenis: "blocklist", cocok: "mengandung", target: "teks", pola: "" }).success).toBe(false);
    expect(regexBerisiko("(\\w*)*x")).toBe(true);
    expect(regexBerisiko("(slot|gacor)\\d{2,3}")).toBe(false);
  });

  it("aturan penulis: ID channel, URL channel, atau nama", () => {
    expect(uraiPenulis("UCabcdefghijklmnopqrstuv")).toEqual({ yt_author_channel_id: "UCabcdefghijklmnopqrstuv", nama: null });
    expect(uraiPenulis("https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv")).toEqual({
      yt_author_channel_id: "UCabcdefghijklmnopqrstuv",
      nama: null,
    });
    expect(uraiPenulis("  Bu Sari ")).toEqual({ yt_author_channel_id: null, nama: "Bu Sari" });
  });

  it("jalur lanjutan setelah login hanya jalur relatif (cegah open redirect)", () => {
    expect(jalurAman("/review")).toBe("/review");
    expect(jalurAman("https://jahat.example")).toBe("/dasbor");
    expect(jalurAman("//jahat.example")).toBe("/dasbor");
    expect(jalurAman("/\\jahat.example")).toBe("/dasbor");
    expect(jalurAman(null)).toBe("/dasbor");
  });
});
