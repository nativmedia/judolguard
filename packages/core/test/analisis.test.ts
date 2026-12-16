import { describe, expect, it, vi } from "vitest";
import { analisis, PENGATURAN_BAWAAN, type KlienJev, type ResponsJev } from "../src/index.js";

function klienPalsu(promosi: number, membahas = 0.05): KlienJev & { tanya: ReturnType<typeof vi.fn> } {
  const tanya = vi.fn(
    async (): Promise<ResponsJev> => ({
      model: "jev-1.14",
      answers: {
        promosi_judol: { type: "noul", noul: promosi },
        membahas_judol: { type: "noul", noul: membahas },
        kategori: {
          type: "choice",
          choice: promosi > 0.5 ? "judol" : "normal",
          probabilities: { judol: promosi, spam_lain: 0, normal: 1 - promosi },
          confidence: 0.9,
        },
        nama_akun_promosi: { type: "noul", noul: 0.01 },
      },
      usage: { input_tokens: 100, output_tokens: 4 },
    }),
  );
  return { model: "jev-1.14", tanya };
}

const pengaturan = { ...PENGATURAN_BAWAAN, mode: "auto" as const };

describe("analisis", () => {
  it("memanggil Jev sekali dan memutus hapus untuk promosi tinggi", async () => {
    const klien = klienPalsu(0.97);
    const h = await analisis(
      { jenis: "komentar", teks: "main di situs gacor wd lancar", penulis: { namaTampilan: "Budi" } },
      { klien, pengaturan },
    );
    expect(klien.tanya).toHaveBeenCalledTimes(1);
    expect(h.keputusan.aksi).toBe("hapus");
    expect(h.keputusan.eksekusi).toBe(true);
  });

  it("penulis yang diblokir kreator dihapus tanpa memanggil Jev", async () => {
    const klien = klienPalsu(0.01);
    const h = await analisis(
      { jenis: "komentar", teks: "halo semua", penulis: { namaTampilan: "Akun X" }, penulisId: "UCblok" },
      { klien, pengaturan, penulisBlocklist: new Set(["UCblok"]) },
    );
    expect(klien.tanya).not.toHaveBeenCalled();
    expect(h.keputusan.aksi).toBe("hapus");
    expect(h.keputusan.alasan).toContain("blocklist_kreator");
    expect(h.prafilter.tanda.some((t) => t.label === "penulis_diblokir")).toBe(true);
  });

  it("allowlist penulis menang atas blocklist penulis", async () => {
    const klien = klienPalsu(0.99);
    const h = await analisis(
      { jenis: "komentar", teks: "slot gacor", penulis: { namaTampilan: "Mod" }, penulisId: "UCmod" },
      { klien, pengaturan, penulisAllowlist: new Set(["UCmod"]), penulisBlocklist: new Set(["UCmod"]) },
    );
    expect(klien.tanya).not.toHaveBeenCalled();
    expect(h.keputusan.aksi).toBe("biarkan");
  });

  it("aturan bawaan bisa dimatikan", async () => {
    const klien = klienPalsu(0.1);
    const h = await analisis(
      { jenis: "komentar", teks: "slot gacor maxwin", penulis: { namaTampilan: "Budi" } },
      { klien, pengaturan, pakaiAturanBawaan: false },
    );
    expect(h.prafilter.tanda).toHaveLength(0);
  });
});
