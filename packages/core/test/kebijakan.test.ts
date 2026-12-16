import { describe, expect, it } from "vitest";
import { putuskan, PengaturanKebijakanSchema, type MasukanKebijakan } from "../src/kebijakan.js";
import type { SkorJev } from "../src/klasifikasi.js";

const skor = (promosi: number, membahas = 0.05, extra: Partial<SkorJev> = {}): SkorJev => ({
  model: "jev-test",
  promosi,
  membahas,
  kategori: promosi > 0.5 ? "judol" : "normal",
  kategoriProb: { judol: promosi, spam_lain: 0, normal: 1 - promosi },
  namaAkun: null,
  usage: { input_tokens: 0, output_tokens: 0 },
  mentah: {},
  ...extra,
});
const auto = PengaturanKebijakanSchema.parse({ mode: "auto" });
const m = (x: Partial<MasukanKebijakan>): MasukanKebijakan => ({
  skor: null,
  kenaBlocklist: false,
  penulisDiAllowlist: false,
  pelanggaranSebelumnya: 0,
  pengaturan: auto,
  ...x,
});

describe("putuskan", () => {
  it("bawaan: mode dry_run, ambang 0.9/0.6/0.3", () => {
    const p = PengaturanKebijakanSchema.parse({});
    expect(p).toMatchObject({ mode: "dry_run", ambangHapus: 0.9, ambangReview: 0.6, ambangMembahas: 0.3, autoBan: false });
  });

  it("hapus bila promosi tinggi dan membahas rendah", () => {
    const k = putuskan(m({ skor: skor(0.95) }));
    expect(k).toMatchObject({ aksi: "hapus", eksekusi: true, hitungPelanggaran: true });
    expect(k.alasan).toContain("promosi_tinggi");
  });

  it("tepat di ambang dihapus", () => {
    expect(putuskan(m({ skor: skor(0.9) })).aksi).toBe("hapus");
  });

  it("promosi tinggi tapi juga membahas -> review, bukan hapus", () => {
    const k = putuskan(m({ skor: skor(0.95, 0.6) }));
    expect(k.aksi).toBe("review");
    expect(k.alasan).toContain("promosi_tinggi_tapi_membahas");
  });

  it("promosi sedang -> review", () => {
    expect(putuskan(m({ skor: skor(0.7) })).aksi).toBe("review");
  });

  it("promosi rendah -> biarkan", () => {
    expect(putuskan(m({ skor: skor(0.2) }))).toMatchObject({ aksi: "biarkan", eksekusi: false });
  });

  it("nama akun judol saja -> review", () => {
    expect(putuskan(m({ skor: skor(0.3, 0.05, { namaAkun: 0.95 }) })).aksi).toBe("review");
  });

  it("spam lain hanya ke review bila diaktifkan", () => {
    const s = skor(0.1, 0.05, { kategori: "spam_lain", kategoriProb: { judol: 0, spam_lain: 0.97, normal: 0.03 } });
    expect(putuskan(m({ skor: s })).aksi).toBe("biarkan");
    const p = PengaturanKebijakanSchema.parse({ mode: "auto", reviewSpamLain: true });
    expect(putuskan(m({ skor: s, pengaturan: p })).aksi).toBe("review");
  });

  it("blocklist kreator memutus hapus tanpa skor", () => {
    expect(putuskan(m({ kenaBlocklist: true })).aksi).toBe("hapus");
  });

  it("allowlist penulis menang atas blocklist dan skor", () => {
    expect(putuskan(m({ kenaBlocklist: true, skor: skor(0.99), penulisDiAllowlist: true })).aksi).toBe("biarkan");
  });

  it("tanpa skor dan tanpa blocklist tidak pernah menghapus", () => {
    expect(putuskan(m({})).aksi).toBe("biarkan");
  });

  it("ambang bisa diatur kreator", () => {
    const p = PengaturanKebijakanSchema.parse({ mode: "auto", ambangHapus: 0.97, ambangReview: 0.5 });
    expect(putuskan(m({ skor: skor(0.95), pengaturan: p })).aksi).toBe("review");
    expect(putuskan(m({ skor: skor(0.55), pengaturan: p })).aksi).toBe("review");
  });

  it("menolak ambang review > ambang hapus", () => {
    expect(() => PengaturanKebijakanSchema.parse({ ambangHapus: 0.8, ambangReview: 0.9 })).toThrow();
  });

  describe("auto-ban", () => {
    const p = PengaturanKebijakanSchema.parse({ mode: "auto", autoBan: true, autoBanSetelah: 3 });
    it("belum mencapai N -> hapus saja", () => {
      expect(putuskan(m({ skor: skor(0.95), pengaturan: p, pelanggaranSebelumnya: 1 })).aksi).toBe("hapus");
    });
    it("pelanggaran ke-N -> hapus_ban", () => {
      const k = putuskan(m({ skor: skor(0.95), pengaturan: p, pelanggaranSebelumnya: 2 }));
      expect(k.aksi).toBe("hapus_ban");
      expect(k.alasan).toContain("auto_ban_pelanggaran");
    });
    it("review tidak memicu ban", () => {
      expect(putuskan(m({ skor: skor(0.7), pengaturan: p, pelanggaranSebelumnya: 10 })).aksi).toBe("review");
    });
  });

  describe("mode", () => {
    it("review: hapus diturunkan jadi review, tidak dieksekusi", () => {
      const p = PengaturanKebijakanSchema.parse({ mode: "review" });
      const k = putuskan(m({ skor: skor(0.95), pengaturan: p }));
      expect(k).toMatchObject({ aksiKebijakan: "hapus", aksi: "review", eksekusi: false, hitungPelanggaran: false });
    });
    it("dry_run: aksi dicatat tapi tidak dieksekusi", () => {
      const p = PengaturanKebijakanSchema.parse({ mode: "dry_run" });
      const k = putuskan(m({ skor: skor(0.95), pengaturan: p }));
      expect(k).toMatchObject({ aksi: "hapus", eksekusi: false, hitungPelanggaran: false });
      expect(k.alasan).toContain("mode_dry_run");
    });
  });
});
