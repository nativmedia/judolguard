/**
 * Klien Jev (TypeSafe System One) lewat OpenCode Go.
 *
 * Kontrak request/respons mengikuti https://docs.typesafe.ai/api (dibaca 2026-12-16):
 *   POST { model, state, questions } -> { model, answers, usage }
 * Endpoint OpenCode Go: https://opencode.ai/inference/go/systemone/v1/systemone
 *
 * Kunci API TIDAK pernah ditulis di kode, log, atau pesan error. Pemanggil
 * menyuntikkannya (biasanya dari process.env.OPENCODE_API_KEY di server/worker).
 */
import { z } from "zod";

export const JEV_URL_BAWAAN = "https://opencode.ai/inference/go/systemone/v1/systemone";
export const JEV_MODEL_BAWAAN = "jev-1.14";

// --- Skema pertanyaan ------------------------------------------------------

const Isi = z.union([z.string(), z.record(z.unknown()), z.array(z.unknown())]);

export const PertanyaanNoulSchema = z.object({
  type: z.literal("noul"),
  instructions: Isi,
  criteria: z.object({ true: Isi.optional(), false: Isi.optional() }).optional(),
});
export const PertanyaanChoiceSchema = z.object({
  type: z.literal("choice"),
  instructions: Isi.optional(),
  criteria: z.record(Isi.nullable()).refine((c) => {
    const n = Object.keys(c).length;
    return n >= 1 && n <= 255;
  }, "Choice butuh 1-255 opsi"),
});
export const PertanyaanScoreSchema = z.object({
  type: z.literal("score"),
  instructions: Isi.optional(),
  criteria: z.array(Isi).min(1).max(10),
});
export const PertanyaanSchema = z.discriminatedUnion("type", [
  PertanyaanNoulSchema,
  PertanyaanChoiceSchema,
  PertanyaanScoreSchema,
]);
export type Pertanyaan = z.infer<typeof PertanyaanSchema>;

export const PermintaanJevSchema = z.object({
  model: z.string().min(1),
  state: Isi,
  questions: z.record(PertanyaanSchema).refine((q) => Object.keys(q).length > 0, "Minimal satu pertanyaan"),
});
export type PermintaanJev = z.infer<typeof PermintaanJevSchema>;

// --- Skema jawaban ---------------------------------------------------------

const Prob = z.number().min(0).max(1);
export const JawabanNoulSchema = z.object({ type: z.literal("noul"), noul: Prob });
export const JawabanChoiceSchema = z.object({
  type: z.literal("choice"),
  choice: z.string(),
  confidence: Prob,
  probabilities: z.record(Prob),
});
export const JawabanScoreSchema = z.object({
  type: z.literal("score"),
  score: z.number(),
  confidence: Prob,
  legend: z.record(z.unknown()),
  probabilities: z.record(Prob),
});
export const JawabanSchema = z.discriminatedUnion("type", [JawabanNoulSchema, JawabanChoiceSchema, JawabanScoreSchema]);
export type JawabanNoul = z.infer<typeof JawabanNoulSchema>;
export type JawabanChoice = z.infer<typeof JawabanChoiceSchema>;

export const ResponsJevSchema = z.object({
  model: z.string(),
  answers: z.record(JawabanSchema),
  usage: z.object({ input_tokens: z.number().int().nonnegative(), output_tokens: z.number().int().nonnegative() }),
});
export type ResponsJev = z.infer<typeof ResponsJevSchema>;

// --- Error -----------------------------------------------------------------

export class JevError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
    readonly bisaDiulang: boolean,
    readonly detail?: unknown,
  ) {
    super(message);
    this.name = "JevError";
  }
}

// --- Klien -----------------------------------------------------------------

export interface OpsiKlienJev {
  apiKey: string;
  url?: string;
  model?: string;
  /** Batas waktu per percobaan, ms. Default 15 detik. */
  timeoutMs?: number;
  /** Jumlah percobaan ulang untuk 429/5xx/jaringan. Default 3. */
  maksUlang?: number;
  /** Untuk test: ganti fetch dan sleep. */
  fetch?: typeof fetch;
  tidur?: (ms: number) => Promise<void>;
}

export interface KlienJev {
  readonly model: string;
  tanya(state: PermintaanJev["state"], questions: PermintaanJev["questions"]): Promise<ResponsJev>;
}

const tidurBawaan = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function buatKlienJev(opsi: OpsiKlienJev): KlienJev {
  if (!opsi.apiKey) throw new JevError("OPENCODE_API_KEY belum diisi", null, false);
  const url = opsi.url ?? JEV_URL_BAWAAN;
  const model = opsi.model ?? JEV_MODEL_BAWAAN;
  const timeoutMs = opsi.timeoutMs ?? 15_000;
  const maksUlang = opsi.maksUlang ?? 3;
  const f = opsi.fetch ?? fetch;
  const tidur = opsi.tidur ?? tidurBawaan;

  async function sekali(body: string): Promise<ResponsJev> {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    let res: Response;
    try {
      res = await f(url, {
        method: "POST",
        headers: { Authorization: `Bearer ${opsi.apiKey}`, "Content-Type": "application/json" },
        body,
        signal: ctrl.signal,
      });
    } catch (e) {
      const habisWaktu = (e as Error)?.name === "AbortError";
      throw new JevError(habisWaktu ? `Jev timeout setelah ${timeoutMs} ms` : "Gagal menghubungi Jev (jaringan)", null, true);
    } finally {
      clearTimeout(timer);
    }

    if (!res.ok) {
      let detail: unknown;
      try {
        detail = await res.json();
      } catch {
        detail = undefined;
      }
      const bisaDiulang = res.status === 429 || res.status >= 500;
      throw new JevError(`Jev menolak request (HTTP ${res.status})`, res.status, bisaDiulang, detail);
    }

    const json: unknown = await res.json();
    const parsed = ResponsJevSchema.safeParse(json);
    if (!parsed.success) {
      throw new JevError("Respons Jev tidak sesuai skema", res.status, false, parsed.error.issues.slice(0, 5));
    }
    return parsed.data;
  }

  return {
    model,
    async tanya(state, questions) {
      const req = PermintaanJevSchema.parse({ model, state, questions });
      const body = JSON.stringify(req);
      let terakhir: JevError | undefined;
      for (let percobaan = 0; percobaan <= maksUlang; percobaan++) {
        try {
          const r = await sekali(body);
          // Pastikan setiap pertanyaan dijawab dengan tipe yang sama
          for (const [id, q] of Object.entries(req.questions)) {
            const a = r.answers[id];
            if (!a || a.type !== q.type) throw new JevError(`Jawaban untuk "${id}" hilang atau tipenya salah`, 200, false);
          }
          return r;
        } catch (e) {
          if (!(e instanceof JevError) || !e.bisaDiulang || percobaan === maksUlang) throw e;
          terakhir = e;
          const jeda = Math.min(8_000, 500 * 2 ** percobaan) + Math.floor(Math.random() * 250);
          await tidur(jeda);
        }
      }
      throw terakhir ?? new JevError("Jev gagal", null, false);
    },
  };
}
