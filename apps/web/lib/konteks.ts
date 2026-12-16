import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { LABEL_ALASAN } from "@judolguard/db";
import { butuhPengguna } from "@/lib/auth";
import { pilihChannelAktif, sumberData } from "@/lib/data";
import type { ChannelRingkas, ItemKeputusan } from "@/lib/data/tipe";

/** Pengguna + channel miliknya + channel aktif. Di-cache per request (layout dan halaman berbagi). */
export const muatKonteks = cache(async () => {
  const pengguna = await butuhPengguna();
  const data = await sumberData();
  const channels = await data.daftarChannel();
  const aktif = await pilihChannelAktif(channels);
  return { pengguna, data, channels, aktif };
});

/** Untuk halaman yang butuh channel siap pakai: arahkan ke onboarding bila belum. */
export async function butuhChannelSiap() {
  const k = await muatKonteks();
  if (!k.aktif || !k.aktif.onboardingSelesai) redirect("/onboarding");
  return k as typeof k & { aktif: ChannelRingkas };
}

export function labelAlasan(item: ItemKeputusan[]): Record<string, string[]> {
  return Object.fromEntries(item.map((it) => [it.id, it.alasan.map((a) => LABEL_ALASAN[a] ?? a)]));
}
