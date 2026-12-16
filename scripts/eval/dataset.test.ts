import { describe, expect, it } from "vitest";
import { join } from "node:path";
import { bacaDataset, KELOMPOK } from "./dataset.js";

describe("dataset uji", () => {
  const data = bacaDataset(join(__dirname, "../../data/dataset.jsonl"));
  it("minimal 80 contoh, semua kelompok ada", () => {
    expect(data.length).toBeGreaterThanOrEqual(80);
    for (const k of KELOMPOK) expect(data.some((d) => d.kelompok === k)).toBe(true);
  });
  it("id unik", () => {
    expect(new Set(data.map((d) => d.id)).size).toBe(data.length);
  });
  it("label konsisten: hanya promosi judol yang diharapkan dihapus", () => {
    for (const d of data) expect(d.harapan === "hapus").toBe(d.kelompok === "promosi_judol");
  });
  it("memuat live chat dan komentar", () => {
    expect(data.some((d) => d.jenis === "live_chat")).toBe(true);
    expect(data.some((d) => d.jenis === "komentar")).toBe(true);
  });
});
