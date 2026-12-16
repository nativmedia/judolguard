/**
 * Eksekutor aksi moderasi: mengubah status komentar di YouTube untuk keputusan berstatus
 * "antre" (dari analisis otomatis maupun permintaan kreator lewat ajukan_aksi()).
 *
 * comments.setModerationStatus menerima maks 50 ID dan berbiaya 50 unit per panggilan,
 * berapa pun jumlah ID-nya. Jadi keputusan dikelompokkan per channel dan per target
 * (heldForReview / rejected+ban / published) lalu dikirim per 50.
 * Bila satu kelompok gagal karena sebagian komentar sudah tidak ada, kelompok dibelah dua
 * sampai komentar yang hilang ketemu, agar komentar lain tetap diproses.
 */
import { YouTubeError, pesanGalat } from "@judolguard/youtube";
import type { DepsWorker } from "./deps.js";
import { adalahGalatKuota, tanganiGalatChannel } from "./galat-channel.js";
import type { KeputusanAntre } from "./repo.js";
import { ChannelPerluDihubungkanUlang } from "./token.js";

export const MAKS_PERCOBAAN = 5;

export interface HasilEksekusi {
  berhasil: number;
  gagal: number;
  ditunda: number;
  panggilan: number;
}

function jedaUlang(percobaan: number): number {
  return [60_000, 5 * 60_000, 15 * 60_000, 60 * 60_000][Math.min(percobaan, 3)]!;
}

export async function jalankanAntrean(deps: DepsWorker, batas = 500): Promise<HasilEksekusi> {
  const hasil: HasilEksekusi = { berhasil: 0, gagal: 0, ditunda: 0, panggilan: 0 };
  /** ID keputusan yang sudah tuntas (berhasil/gagal) dalam putaran ini. */
  const selesai = new Set<string>();
  const antre = await deps.repo.ambilAntre(batas);
  if (antre.length === 0) return hasil;

  const perChannel = new Map<string, KeputusanAntre[]>();
  for (const k of antre) perChannel.set(k.channelId, [...(perChannel.get(k.channelId) ?? []), k]);

  for (const [channelId, daftar] of perChannel) {
    // Pemulihan dulu (salah hapus paling merugikan), lalu ban, lalu sembunyikan.
    const urutan = (k: KeputusanAntre) => (k.targetYt === "published" ? 0 : k.banPenulis ? 1 : 2);
    const kelompok = new Map<string, KeputusanAntre[]>();
    for (const k of [...daftar].sort((a, b) => urutan(a) - urutan(b))) {
      const kunci = `${k.targetYt}:${k.banPenulis}`;
      kelompok.set(kunci, [...(kelompok.get(kunci) ?? []), k]);
    }
    try {
      for (const isi of kelompok.values()) {
        for (let i = 0; i < isi.length; i += 50) await kirim(deps, channelId, isi.slice(i, i + 50), hasil, selesai);
      }
    } catch (e) {
      // Galat tingkat channel (kuota habis, izin dicabut): sisa antrean channel ini ditunda.
      const sisa = daftar.filter((k) => !selesai.has(k.id));
      const jenis = await tanganiGalatChannel(deps, channelId, e, "eksekusi");
      if (jenis === "kuota") {
        await deps.repo.tundaAntre(sisa.map((k) => k.id), new Date(deps.sekarang().getTime() + 15 * 60_000), "Menunggu kuota YouTube");
        hasil.ditunda += sisa.length;
      } else {
        const pesan = e instanceof YouTubeError ? pesanGalat(e) : e instanceof ChannelPerluDihubungkanUlang ? "Channel perlu dihubungkan ulang" : "Gagal diproses";
        await deps.repo.tandaiGagal(sisa.map((k) => k.id), pesan, null);
        hasil.gagal += sisa.length;
      }
    }
  }
  deps.log.info("eksekusi antrean", { ...hasil });
  return hasil;
}

async function kirim(
  deps: DepsWorker,
  channelId: string,
  isi: KeputusanAntre[],
  hasil: HasilEksekusi,
  selesai: Set<string>,
): Promise<void> {
  const contoh = isi[0]!;
  const yt = deps.youtube(channelId);
  try {
    hasil.panggilan++;
    await yt.aturStatusModerasi(
      isi.map((k) => k.ytCommentId),
      contoh.targetYt,
      { banAuthor: contoh.banPenulis && contoh.targetYt === "rejected" },
    );
    await deps.repo.tandaiDieksekusi(isi.map((k) => k.id), contoh.targetYt, contoh.banPenulis);
    for (const k of isi) selesai.add(k.id);
    hasil.berhasil += isi.length;
  } catch (e) {
    if (adalahGalatKuota(e) || !(e instanceof YouTubeError)) throw e;
    if (e.kategori === "channel_bermasalah" || e.kategori === "token") throw e;

    // Komentar hilang / parameter ditolak: belah dua untuk menemukan yang bermasalah.
    if ((e.kategori === "tidak_ditemukan" || e.kategori === "permintaan_salah") && isi.length > 1) {
      const tengah = Math.ceil(isi.length / 2);
      await kirim(deps, channelId, isi.slice(0, tengah), hasil, selesai);
      await kirim(deps, channelId, isi.slice(tengah), hasil, selesai);
      return;
    }
    const ids = isi.map((k) => k.id);
    for (const id of ids) selesai.add(id);
    if (e.bisaDiulang) {
      const masihBoleh = isi.filter((k) => k.percobaan + 1 < MAKS_PERCOBAAN);
      const habis = isi.filter((k) => k.percobaan + 1 >= MAKS_PERCOBAAN);
      if (masihBoleh.length) {
        const ulang = new Date(deps.sekarang().getTime() + jedaUlang(contoh.percobaan));
        await deps.repo.tandaiGagal(masihBoleh.map((k) => k.id), pesanGalat(e), ulang);
        hasil.ditunda += masihBoleh.length;
      }
      if (habis.length) {
        await deps.repo.tandaiGagal(habis.map((k) => k.id), pesanGalat(e), null);
        hasil.gagal += habis.length;
      }
      return;
    }
    await deps.repo.tandaiGagal(ids, pesanGalat(e), null);
    await deps.repo.catatError(channelId, "eksekusi", e.alasan ?? e.kategori, e.message, { jumlah: ids.length });
    hasil.gagal += ids.length;
  }
}
