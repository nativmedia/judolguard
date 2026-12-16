import { describe, expect, it, vi } from "vitest";
import { buatKlienJev, JevError } from "../src/jev.js";
import { bangunPertanyaan, bacaJawaban, bangunState } from "../src/klasifikasi.js";
import { normalisasi } from "../src/normalize.js";

const RAHASIA = "sk-rahasia-jangan-bocor";
const jawabanOk = {
  model: "jev-1.14.0",
  answers: {
    promosi_judol: { type: "noul", noul: 0.97 },
    membahas_judol: { type: "noul", noul: 0.04 },
    kategori: { type: "choice", choice: "judol", confidence: 0.94, probabilities: { judol: 0.96, spam_lain: 0.03, normal: 0.01 } },
    nama_akun_promosi: { type: "noul", noul: 0.88 },
  },
  usage: { input_tokens: 412, output_tokens: 40 },
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function klien(fetchMock: typeof fetch) {
  return buatKlienJev({ apiKey: RAHASIA, fetch: fetchMock, tidur: async () => {} });
}
const q = bangunPertanyaan();

describe("klien Jev", () => {
  it("mengirim body sesuai kontrak dan header Bearer", async () => {
    const f = vi.fn(async () => json(200, jawabanOk));
    const r = await klien(f as unknown as typeof fetch).tanya({ pesan: "x" }, q);
    expect(r.answers.promosi_judol).toEqual({ type: "noul", noul: 0.97 });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://opencode.ai/inference/go/systemone/v1/systemone");
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${RAHASIA}`);
    const body = JSON.parse(String(init.body));
    expect(body.model).toBe("jev-1.14");
    expect(Object.keys(body.questions)).toEqual(["promosi_judol", "membahas_judol", "kategori", "nama_akun_promosi"]);
    expect(body.questions.kategori.criteria).toHaveProperty("spam_lain");
  });

  it("mengulang pada 429/5xx lalu berhasil", async () => {
    const f = vi.fn().mockResolvedValueOnce(json(429, {})).mockResolvedValueOnce(json(503, {})).mockResolvedValueOnce(json(200, jawabanOk));
    await klien(f as unknown as typeof fetch).tanya({}, q);
    expect(f).toHaveBeenCalledTimes(3);
  });

  it("tidak mengulang pada 400/422", async () => {
    const f = vi.fn(async () => json(422, { detail: [{ loc: ["body", "state"], msg: "Field required", type: "missing" }] }));
    await expect(klien(f as unknown as typeof fetch).tanya({}, q)).rejects.toMatchObject({ status: 422, bisaDiulang: false });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("menyerah setelah batas ulang", async () => {
    const f = vi.fn(async () => json(500, {}));
    await expect(klien(f as unknown as typeof fetch).tanya({}, q)).rejects.toBeInstanceOf(JevError);
    expect(f).toHaveBeenCalledTimes(4);
  });

  it("menolak respons yang tidak sesuai skema", async () => {
    const f = vi.fn(async () => json(200, { model: "x", answers: { promosi_judol: { type: "noul", noul: 7 } }, usage: { input_tokens: 1, output_tokens: 1 } }));
    await expect(klien(f as unknown as typeof fetch).tanya({}, q)).rejects.toThrow(/skema/);
  });

  it("menolak jawaban yang hilang", async () => {
    const f = vi.fn(async () => json(200, { ...jawabanOk, answers: { promosi_judol: jawabanOk.answers.promosi_judol } }));
    await expect(klien(f as unknown as typeof fetch).tanya({}, q)).rejects.toThrow(/hilang/);
  });

  it("pesan error tidak pernah memuat API key", async () => {
    const f = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    try {
      await klien(f as unknown as typeof fetch).tanya({}, q);
    } catch (e) {
      expect(JSON.stringify({ m: (e as Error).message, d: (e as JevError).detail })).not.toContain(RAHASIA);
    }
  });

  it("menolak dibuat tanpa API key", () => {
    expect(() => buatKlienJev({ apiKey: "" })).toThrow(/OPENCODE_API_KEY/);
  });
});

describe("state dan jawaban", () => {
  it("state memuat teks asli, normal, penulis, judul, jenis", () => {
    const s = bangunState(
      { jenis: "live_chat", teks: "𝐒𝐋𝐎𝐓", penulis: { namaTampilan: "DEWA777", handle: "@dewa777" }, judulVideo: "LIVE" },
      normalisasi("𝐒𝐋𝐎𝐓"),
      normalisasi("DEWA777 @dewa777"),
      [],
    );
    expect(s).toMatchObject({
      jenis: "pesan live chat",
      judul_video: "LIVE",
      penulis: { nama_tampilan: "DEWA777", handle: "@dewa777" },
      pesan: { teks_asli: "𝐒𝐋𝐎𝐓", teks_dinormalisasi: "slot" },
    });
    expect(s).not.toHaveProperty("tanda_prafilter");
  });

  it("membaca jawaban menjadi skor", () => {
    const s = bacaJawaban(jawabanOk as never);
    expect(s).toMatchObject({ promosi: 0.97, membahas: 0.04, kategori: "judol", namaAkun: 0.88 });
  });
});
