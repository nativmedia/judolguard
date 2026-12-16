import { EnkripsiError, KuotaTidakCukupError, pesanGalat, YouTubeError } from "@judolguard/youtube";
import type { DepsWorker } from "./deps.js";
import { ChannelPerluDihubungkanUlang } from "./token.js";

export type JenisGalat = "kuota" | "channel" | "sementara" | "lain";

export function adalahGalatKuota(e: unknown): boolean {
  return e instanceof KuotaTidakCukupError || (e instanceof YouTubeError && e.kategori === "kuota_habis");
}

/**
 * Tangani galat saat memproses sebuah channel: perbarui status channel bila masalahnya
 * ada di izin/akun, catat ke error_log bila bukan masalah kuota biasa.
 */
export async function tanganiGalatChannel(deps: DepsWorker, channelId: string, e: unknown, sumber: string): Promise<JenisGalat> {
  const { repo, log } = deps;
  if (adalahGalatKuota(e)) {
    log.info("kuota tidak cukup, ditunda", { channelId, sumber });
    return "kuota";
  }
  if (e instanceof ChannelPerluDihubungkanUlang) {
    log.peringatan("channel perlu dihubungkan ulang", { channelId });
    return "channel";
  }
  if (e instanceof EnkripsiError) {
    await repo.setStatusChannel(channelId, "error", "Rahasia channel tidak bisa dibuka. Hubungkan ulang channel.");
    await repo.catatError(channelId, sumber, "enkripsi", e.message);
    return "channel";
  }
  if (e instanceof YouTubeError) {
    if (e.kategori === "tanpa_izin") {
      await repo.setStatusChannel(channelId, "no_permission", pesanGalat(e));
      await repo.catatError(channelId, sumber, e.alasan, e.message);
      return "channel";
    }
    if (e.kategori === "channel_bermasalah") {
      await repo.setStatusChannel(channelId, "error", pesanGalat(e));
      await repo.catatError(channelId, sumber, e.alasan, e.message);
      return "channel";
    }
    await repo.catatError(channelId, sumber, e.alasan ?? e.kategori, e.message, { status: e.status });
    return e.bisaDiulang ? "sementara" : "lain";
  }
  const err = e as Error;
  await repo.catatError(channelId, sumber, err?.name ?? null, err?.message ?? String(e));
  log.galat("galat tak terduga", { channelId, sumber, galat: err });
  return "lain";
}
