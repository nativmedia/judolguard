/** Format angka dan waktu untuk antarmuka (bahasa Indonesia, zona WIB). */
const ZONA = "Asia/Jakarta";

export function angka(n: number): string {
  return new Intl.NumberFormat("id-ID").format(n);
}

export function persen(p: number | null | undefined, digit = 0): string {
  if (p == null || Number.isNaN(p)) return "–";
  return `${(p * 100).toFixed(digit)}%`;
}

export function tanggalWaktu(iso: string | null | undefined): string {
  if (!iso) return "–";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: ZONA,
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function tanggalPendek(hari: string): string {
  // hari: YYYY-MM-DD (tanggal WIB dari view statistik_harian)
  const [y, m, d] = hari.split("-").map(Number);
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(Date.UTC(y!, m! - 1, d!)),
  );
}

/** "3 menit lalu", "kemarin", dst. */
export function relatif(iso: string | null | undefined, sekarang = new Date()): string {
  if (!iso) return "belum pernah";
  const detik = Math.round((new Date(iso).getTime() - sekarang.getTime()) / 1000);
  const rtf = new Intl.RelativeTimeFormat("id-ID", { numeric: "auto" });
  const abs = Math.abs(detik);
  if (abs < 60) return rtf.format(detik, "second");
  if (abs < 3600) return rtf.format(Math.round(detik / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(detik / 3600), "hour");
  return rtf.format(Math.round(detik / 86400), "day");
}

/** Tanggal hari ini (YYYY-MM-DD) di WIB, cocok dengan kolom `hari` di statistik_harian. */
export function hariIniWib(sekarang = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONA, year: "numeric", month: "2-digit", day: "2-digit" }).format(
    sekarang,
  );
}
