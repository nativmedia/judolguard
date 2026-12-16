/**
 * Fitur "Cek video": periksa komentar di satu video atas permintaan kreator.
 * Lihat docs/keputusan/0007-cek-video.md.
 *
 * 1. videos.list (1 unit): pastikan video ada, ambil judul dan channel pemiliknya.
 * 2. commentThreads.list?videoId= (1 unit per 100 thread), terbaru dulu.
 * 3a. Video milik channel ini: semua komentar (sampai batas halaman) dan balasan lengkapnya
 *     (comments.list?parentId=) disimpan seperti pemindaian biasa, dianalisis, lalu ditindak
 *     sesuai mode kreator. Tidak ada batas umur komentar: kreator memang meminta video lama
 *     diperiksa. Thread TIDAK didaftarkan ke cek ulang berkala, agar thread lama tidak
 *     menggeser thread yang benar-benar sedang ramai.
 * 3b. Video channel lain: hanya laporan, karena YouTube hanya mengizinkan pemilik channel
 *     memoderasi komentar. Jumlah komentar yang dianalisis dibatasi (biaya Jev), balasan
 *     di luar 5 yang ikut di thread tidak diambil, dan hanya komentar yang terdeteksi judol
 *     atau perlu dicek yang disimpan.
 */
import { analisis } from "@judolguard/core";
import { KuotaTidakCukupError, pesanGalat, YouTubeError, type KomentarYT, type VideoYT } from "@judolguard/youtube";
import { analisisPesan, denganKonkurensi, siapkan } from "./analisis.js";
import type { DepsWorker } from "./deps.js";
import { adalahGalatKuota, tanganiGalatChannel } from "./galat-channel.js";
import { ambilBalasan, kePesanBaru } from "./komentar.js";
import type { ChannelPindai, HasilPemeriksaan, ItemLaporan, PemeriksaanVideo } from "./repo.js";
import { ChannelPerluDihubungkanUlang } from "./token.js";

export interface HasilPeriksaVideo extends HasilPemeriksaan {
  /** Keputusan yang masuk antrean eksekusi (hanya video sendiri). */
  antre: number;
}

const PESAN = {
  channel: "Akses ke channel bermasalah. Hubungkan ulang channel di halaman Pengaturan.",
  tidakDitemukan: "Video tidak ditemukan. Pastikan tautannya benar dan videonya tidak bersifat pribadi.",
  komentarNonaktif: "Komentar dinonaktifkan untuk video ini.",
  dilarang: "YouTube tidak mengizinkan membaca komentar video ini (misalnya video khusus anggota).",
  kuotaLedger: "Sisa kuota YouTube hari ini disimpan untuk pemantauan rutin. Coba lagi setelah kuota direset (tengah malam waktu Pasifik: 15.00 WIB, atau 14.00 WIB saat musim panas AS).",
  jev: "Analisis komentar gagal. Coba lagi nanti.",
  lain: "Terjadi kesalahan saat memeriksa video. Coba lagi nanti.",
} as const;

export async function periksaVideo(deps: DepsWorker, p: PemeriksaanVideo): Promise<HasilPeriksaVideo> {
  const { repo, opsi, log } = deps;
  const hasil: HasilPeriksaVideo = {
    status: "selesai",
    milikSendiri: null,
    judulVideo: null,
    thumbnailUrl: null,
    komentarDibaca: 0,
    komentarBaru: 0,
    terpotong: false,
    judol: 0,
    review: 0,
    galat: null,
    antre: 0,
  };
  const selesai = async (h: HasilPeriksaVideo, item: ItemLaporan[] = []) => {
    await repo.selesaikanPemeriksaanVideo(p.id, h, item);
    return h;
  };
  const gagal = (pesan: string) => selesai({ ...hasil, status: "gagal", galat: pesan });

  const channel = await repo.ambilChannel(p.channelId);
  if (!channel || channel.status !== "active") return gagal(PESAN.channel);

  const yt = deps.youtube(channel.id);
  const komentar: KomentarYT[] = [];
  let video: VideoYT | undefined;

  try {
    [video] = await yt.daftarVideo([p.ytVideoId]);
    if (!video) return gagal(PESAN.tidakDitemukan);
    hasil.judulVideo = video.judul;
    hasil.thumbnailUrl = video.thumbnailUrl;
    hasil.milikSendiri = video.channelId === channel.ytChannelId;
    if (hasil.milikSendiri) await repo.simpanVideo(channel.id, [{ id: video.id, judul: video.judul, publishedAt: video.publishedAt }]);

    const batasPesan = hasil.milikSendiri ? Number.POSITIVE_INFINITY : opsi.maksKomentarCekVideoLain;
    const perluBalasan: string[] = [];
    let pageToken: string | undefined;
    for (let hal = 1; ; hal++) {
      const r = await yt.daftarThreadVideo({ videoId: p.ytVideoId, pageToken });
      for (const t of r.thread) {
        komentar.push(t.teratas, ...t.balasan);
        if (t.totalReplyCount > t.balasan.length) {
          if (hasil.milikSendiri) perluBalasan.push(t.id);
          else hasil.terpotong = true;
        }
      }
      if (!r.nextPageToken) break;
      if (hal >= opsi.maksHalamanCekVideo || komentar.length >= batasPesan) {
        hasil.terpotong = true;
        break;
      }
      pageToken = r.nextPageToken;
    }
    for (const id of perluBalasan) komentar.push(...(await ambilBalasan(deps, channel.id, id)));
  } catch (e) {
    hasil.status = "gagal";
    hasil.galat = await pesanGalatPeriksa(deps, channel.id, e, hasil.milikSendiri);
    // Lanjut: komentar yang sudah terbaca tetap diproses.
  }

  if (hasil.milikSendiri === true) {
    const unik = new Map<string, NonNullable<ReturnType<typeof kePesanBaru>>>();
    for (const k of komentar) {
      const pesan = kePesanBaru(channel, k);
      if (pesan) unik.set(pesan.ytId, pesan);
    }
    hasil.komentarDibaca = unik.size;
    const idBaru = await repo.simpanPesan([...unik.values()]);
    hasil.komentarBaru = idBaru.length;
    if (idBaru.length > 0) {
      const a = await analisisPesan(deps, idBaru);
      hasil.antre = a.antre;
    }
    Object.assign(hasil, await repo.ringkasanVideo(channel.id, p.ytVideoId));
    log.info("cek video selesai", { checkId: p.id, milikSendiri: true, dibaca: hasil.komentarDibaca, baru: hasil.komentarBaru });
    return selesai(hasil);
  }

  if (hasil.milikSendiri === false && video) {
    // Komentar pemilik video sendiri tidak dinilai.
    const unik = new Map<string, KomentarYT>();
    for (const k of komentar) {
      if (!k.teks.trim() || (k.penulisChannelId && k.penulisChannelId === video.channelId)) continue;
      unik.set(k.id, k);
    }
    let daftar = [...unik.values()];
    if (daftar.length > opsi.maksKomentarCekVideoLain) {
      daftar = daftar.slice(0, opsi.maksKomentarCekVideoLain);
      hasil.terpotong = true;
    }
    hasil.komentarDibaca = daftar.length;
    const lap = await analisisLaporan(deps, channel, video, daftar);
    hasil.komentarBaru = lap.dianalisis;
    hasil.judol = lap.item.filter((x) => x.hasil === "judol").length;
    hasil.review = lap.item.filter((x) => x.hasil === "review").length;
    if (daftar.length > 0 && lap.dianalisis === 0 && hasil.status === "selesai") {
      hasil.status = "gagal";
      hasil.galat = PESAN.jev;
    }
    log.info("cek video selesai", { checkId: p.id, milikSendiri: false, dibaca: hasil.komentarDibaca, judol: hasil.judol });
    return selesai(hasil, lap.item);
  }

  return selesai(hasil);
}

/**
 * Nilai komentar video channel lain tanpa menyimpan keputusan moderasi. Memakai ambang dan
 * aturan kata kreator, tanpa daftar penulis dan tanpa hitungan pelanggaran (itu milik channel
 * kreator sendiri). Hasilnya mengikuti aksi kebijakan sebelum mode diterapkan.
 */
async function analisisLaporan(
  deps: DepsWorker,
  channel: ChannelPindai,
  video: VideoYT,
  daftar: KomentarYT[],
): Promise<{ item: ItemLaporan[]; dianalisis: number }> {
  const { repo, log } = deps;
  const k = await repo.ambilKonteks(channel.id);
  if (!k) return { item: [], dianalisis: 0 };
  const ctx = siapkan(k);
  const item: ItemLaporan[] = [];
  let dianalisis = 0;
  let galatDicatat = false;

  await denganKonkurensi(daftar, deps.opsi.jevKonkurensi, async (km) => {
    try {
      const h = await analisis(
        {
          jenis: "komentar",
          teks: km.teks,
          penulis: { namaTampilan: km.penulisNama, handle: km.penulisHandle },
          judulVideo: video.judul,
          penulisId: km.penulisChannelId,
        },
        {
          klien: deps.jev,
          pengaturan: ctx.pengaturan,
          aturan: ctx.aturan,
          penulisAllowlist: new Set(),
          penulisBlocklist: new Set(),
          pakaiAturanBawaan: ctx.pakaiBawaan,
          pelanggaranSebelumnya: 0,
        },
      );
      dianalisis++;
      if (h.skor) {
        await repo.catatPemakaianJev(channel.id, {
          model: h.skor.model,
          inputTokens: h.skor.usage.input_tokens,
          outputTokens: h.skor.usage.output_tokens,
        });
      }
      const aksi = h.keputusan.aksiKebijakan;
      if (aksi === "biarkan") return;
      item.push({
        ytCommentId: km.id,
        ytParentId: km.parentId,
        authorNama: km.penulisNama,
        authorHandle: km.penulisHandle,
        teks: km.teks,
        publishedAt: km.publishedAt,
        hasil: aksi === "review" ? "review" : "judol",
        promosi: h.skor?.promosi ?? null,
        alasan: h.keputusan.alasan,
      });
    } catch (e) {
      if (!galatDicatat) {
        galatDicatat = true;
        await repo.catatError(channel.id, "cek_video", (e as Error)?.name ?? null, (e as Error)?.message ?? String(e));
      }
      log.peringatan("analisis laporan gagal", { commentId: km.id, galat: e as Error });
    }
  });
  // Urutan stabil untuk tampilan: judol dulu, lalu skor promosi tertinggi.
  item.sort((a, b) => (a.hasil === b.hasil ? (b.promosi ?? 0) - (a.promosi ?? 0) : a.hasil === "judol" ? -1 : 1));
  return { item, dianalisis };
}

async function pesanGalatPeriksa(deps: DepsWorker, channelId: string, e: unknown, milikSendiri: boolean | null): Promise<string> {
  if (e instanceof ChannelPerluDihubungkanUlang) {
    await tanganiGalatChannel(deps, channelId, e, "cek_video");
    return PESAN.channel;
  }
  if (adalahGalatKuota(e)) {
    await tanganiGalatChannel(deps, channelId, e, "cek_video");
    return e instanceof KuotaTidakCukupError ? PESAN.kuotaLedger : pesanGalat(e as YouTubeError);
  }
  if (e instanceof YouTubeError) {
    if (e.kategori === "komentar_nonaktif") return PESAN.komentarNonaktif;
    if (e.kategori === "tidak_ditemukan") return PESAN.tidakDitemukan;
    // Di video channel lain, "forbidden" bukan berarti izin channel kreator hilang.
    if (milikSendiri === false && e.kategori === "tanpa_izin") {
      await deps.repo.catatError(channelId, "cek_video", e.alasan, e.message);
      return PESAN.dilarang;
    }
    const jenis = await tanganiGalatChannel(deps, channelId, e, "cek_video");
    return jenis === "channel" ? PESAN.channel : pesanGalat(e);
  }
  await tanganiGalatChannel(deps, channelId, e, "cek_video");
  return PESAN.lain;
}
