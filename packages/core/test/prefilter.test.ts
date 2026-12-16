import { describe, expect, it } from "vitest";
import { prafilter } from "../src/prefilter.js";

const label = (teks: string, penulis = "Budi", aturan = undefined as Parameters<typeof prafilter>[0]["aturan"]) =>
  prafilter({ teks, penulis, aturan }).tanda.map((t) => t.label);

describe("prafilter", () => {
  it("menandai kata kunci kuat walau disamarkan", () => {
    expect(label("𝐒𝐋𝐎𝐓 𝐆𝐀𝐂𝐎𝐑")).toContain("kata:gacor");
    expect(label("g4cor parah")).toContain("kata:gacor");
    expect(label("m a x w i n")).toContain("kata:maxwin");
  });

  it("menandai ajakan ke profil/bio", () => {
    expect(label("cek profil aku kak")).toContain("ajakan_profil");
    expect(label("link di bio ya")).toContain("ajakan_profil");
  });

  it("menandai pola nama situs di teks dan nama penulis", () => {
    expect(label("main di pulauwin88 aja")).toContain("pola_nama_situs");
    expect(label("mantap bang", "PULAUWIN88 RESMI")).toContain("penulis_nama_situs");
    expect(label("keren", "𝐃𝐄𝐖𝐀𝐆𝐀𝐂𝐎𝐑𝟕𝟕𝟕")).toContain("penulis_kata_judol");
  });

  it("kata umum hanya berbobot lemah", () => {
    const r = prafilter({ teks: "slot waktu tayang jam berapa", penulis: "Ahmad" });
    expect(r.skorKuat).toBe(0);
    expect(r.tanda.map((t) => t.label)).toContain("kata:slot");
  });

  it("allowlist kreator meredam tanda yang tertutup frasanya", () => {
    const r = prafilter({
      teks: "slot waktu tayang jam berapa",
      penulis: "Ahmad",
      aturan: [{ jenis: "allowlist", cocok: "persis", target: "teks", pola: "slot waktu" }],
    });
    expect(r.tanda.map((t) => t.label)).not.toContain("kata:slot");
  });

  it("blocklist kreator memutus walau disamarkan", () => {
    const aturan = [{ jenis: "blocklist" as const, cocok: "persis" as const, target: "teks" as const, pola: "garuda303" }];
    expect(prafilter({ teks: "main di 𝐆𝐀𝐑𝐔𝐃𝐀𝟑𝟎𝟑 bos", penulis: "x", aturan }).kenaBlocklist).toBe(true);
    expect(prafilter({ teks: "garuda pancasila", penulis: "x", aturan }).kenaBlocklist).toBe(false);
  });

  it("blocklist tidak bisa diredam allowlist", () => {
    const r = prafilter({
      teks: "slot waktu garuda303",
      penulis: "x",
      aturan: [
        { jenis: "allowlist", cocok: "mengandung", target: "teks", pola: "garuda303" },
        { jenis: "blocklist", cocok: "persis", target: "teks", pola: "garuda303" },
      ],
    });
    expect(r.kenaBlocklist).toBe(true);
  });

  it("blocklist nama penulis", () => {
    const aturan = [{ jenis: "blocklist" as const, cocok: "mengandung" as const, target: "penulis" as const, pola: "dewa777" }];
    expect(prafilter({ teks: "halo", penulis: "DEWA777 resmi @dewa777", aturan }).kenaBlocklist).toBe(true);
  });

  it("regex kreator yang rusak diabaikan, tidak melempar error", () => {
    const aturan = [{ jenis: "blocklist" as const, cocok: "regex" as const, target: "teks" as const, pola: "([" }];
    expect(prafilter({ teks: "apa saja", penulis: "x", aturan }).kenaBlocklist).toBe(false);
  });

  it("menandai tautan dan penyamaran", () => {
    expect(label("klaim di bit.ly/abc123")).toContain("tautan");
    expect(label("𝐒𝐋𝐎𝐓")).toContain("penyamaran_teks");
  });

  it("komentar normal tanpa tanda", () => {
    expect(prafilter({ teks: "Resep rendangnya mantap, besok mau coba masak", penulis: "Ibu Yanti" }).tanda).toEqual([]);
  });
});
