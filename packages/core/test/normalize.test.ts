import { describe, expect, it } from "vitest";
import { normalisasi } from "../src/normalize.js";

describe("normalisasi", () => {
  it.each([
    ["𝐒𝐋𝐎𝐓 𝐆𝐀𝐂𝐎𝐑", "slot gacor", "unicode_fancy"],
    ["ｓｌｏｔ ｍａｘｗｉｎ", "slot maxwin", "unicode_fancy"],
    ["Ⓢⓛⓞⓣ", "slot", "unicode_fancy"],
    ["🅢🅛🅞🅣", "slot", "unicode_fancy"],
    ["🆂🅻🅾🆃", "slot", "unicode_fancy"],
    ["🇸🇱🇴🇹", "slot", "unicode_fancy"],
    ["𝔾𝔸ℂ𝕆ℝ", "gacor", "unicode_fancy"],
    ["ꜱʟᴏᴛ", "slot", "homoglyph"],
    ["ѕlоt", "slot", "homoglyph"], // ѕ dan о Kiril
    ["g4cor", "gacor", "angka_pengganti_huruf"],
    ["sl0t m@xw1n", "slot maxwin", "angka_pengganti_huruf"],
    ["s.l.o.t", "slot", "huruf_dipisah"],
    ["G🔥A🔥C🔥O🔥R", "gacor", "huruf_dipisah"],
    ["s​l​o​t", "slot", "karakter_tak_terlihat"],
    ["P̷U̷L̷A̷U̷W̷I̷N̷", "pulauwin", "diakritik"],
  ])("%s -> %s", (asli, normal, jejak) => {
    const h = normalisasi(asli);
    expect(h.normal).toBe(normal);
    expect(h.asli).toBe(asli);
    expect(h.jejak).toContain(jejak);
  });

  it("mempertahankan angka khas judol di ujung kata", () => {
    expect(normalisasi("DEWA777 dan gacor88").normal).toBe("dewa777 dan gacor88");
  });

  it("tidak merusak angka biasa", () => {
    expect(normalisasi("harga 4 ribu, jam 10").normal).toBe("harga 4 ribu jam 10");
    expect(normalisasi("Angkatan 88 hadir").normal).toBe("angkatan 88 hadir");
  });

  it("tidak merapatkan dua huruf tunggal (teks normal)", () => {
    expect(normalisasi("aku di a b").normal).toBe("aku di a b");
  });

  it("merapatkan huruf berulang di varian rapat", () => {
    const h = normalisasi("gacoooor bangeeet");
    expect(h.normal).toBe("gacoooor bangeeet");
    expect(h.rapat).toBe("gacor banget");
  });

  it("teks biasa tidak diberi jejak", () => {
    expect(normalisasi("Resep rendangnya mantap, besok mau coba").jejak).toEqual([]);
  });

  it("string kosong aman", () => {
    expect(normalisasi("").normal).toBe("");
  });
});
