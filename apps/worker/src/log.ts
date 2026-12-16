/**
 * Logger JSON sederhana. Nilai dengan kunci yang mirip rahasia disamarkan, dan string yang
 * terlihat seperti token Google/OpenCode dipotong, agar tidak pernah masuk log.
 */
const KUNCI_RAHASIA = /(token|secret|key|authorization|password|refresh)/i;
const POLA_TOKEN = /(ya29\.[\w-]+|1\/\/[\w-]+|sk-[\w-]{8,}|Bearer\s+[\w.-]+)/g;

function bersihkan(v: unknown, kedalaman = 0): unknown {
  if (kedalaman > 4) return "[dalam]";
  if (typeof v === "string") return v.replace(POLA_TOKEN, "[disamarkan]");
  if (Array.isArray(v)) return v.map((x) => bersihkan(x, kedalaman + 1));
  if (v instanceof Error) return { nama: v.name, pesan: bersihkan(v.message, kedalaman + 1) };
  if (v && typeof v === "object") {
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) o[k] = KUNCI_RAHASIA.test(k) ? "[disamarkan]" : bersihkan(x, kedalaman + 1);
    return o;
  }
  return v;
}

export interface Log {
  info(pesan: string, data?: Record<string, unknown>): void;
  peringatan(pesan: string, data?: Record<string, unknown>): void;
  galat(pesan: string, data?: Record<string, unknown>): void;
}

export function buatLog(tulis: (baris: string) => void = (b) => console.log(b)): Log {
  const keluar = (tingkat: string, pesan: string, data?: Record<string, unknown>) =>
    tulis(JSON.stringify({ t: new Date().toISOString(), tingkat, pesan, ...(data ? (bersihkan(data) as object) : {}) }));
  return {
    info: (p, d) => keluar("info", p, d),
    peringatan: (p, d) => keluar("peringatan", p, d),
    galat: (p, d) => keluar("galat", p, d),
  };
}

export const logSenyap: Log = { info: () => {}, peringatan: () => {}, galat: () => {} };
export { bersihkan as _bersihkanUntukTes };
