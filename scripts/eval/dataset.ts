import { readFileSync } from "node:fs";
import { z } from "zod";

export const KELOMPOK = ["promosi_judol", "anti_judol", "berita_judol", "spam_lain", "normal"] as const;

export const ContohDatasetSchema = z.object({
  id: z.string(),
  kelompok: z.enum(KELOMPOK),
  jenis: z.enum(["komentar", "live_chat"]),
  judul_video: z.string().nullable(),
  penulis: z.object({ namaTampilan: z.string(), handle: z.string().nullable().optional() }),
  teks: z.string().min(1),
  /** Aksi otomatis yang diharapkan. Promosi judol -> hapus, selain itu -> biarkan. */
  harapan: z.enum(["hapus", "biarkan"]),
  catatan: z.string().optional(),
});
export type ContohDataset = z.infer<typeof ContohDatasetSchema>;

export function bacaDataset(path: string): ContohDataset[] {
  return readFileSync(path, "utf8")
    .split("\n")
    .filter((l) => l.trim().length > 0)
    .map((l, i) => {
      const r = ContohDatasetSchema.safeParse(JSON.parse(l));
      if (!r.success) throw new Error(`Baris ${i + 1} dataset tidak valid: ${r.error.issues[0]?.message}`);
      return r.data;
    });
}
