/**
 * Pemindaian komentar video sebuah channel.
 *
 * 1. commentThreads.list (allThreadsRelatedToChannelId, order=time, 100/halaman, 1 unit)
 *    dibaca dari yang terbaru sampai melewati watermark (waktu terbit komentar teratas
 *    terakhir yang sudah diperiksa) dikurangi tumpang tindih beberapa menit.
 * 2. Balasan: thread hanya membawa maksimal 5 balasan. Bila totalReplyCount lebih besar,
 *    sisanya diambil dengan comments.list?parentId= (1 unit/100 balasan).
 * 3. Balasan baru di thread LAMA tidak membuat thread naik ke atas urutan waktu, padahal
 *    spam judol sering masuk sebagai balasan komentar populer. Karena itu, tiap beberapa menit
 *    thread yang aktif beberapa hari terakhir dicek ulang lewat commentThreads.list?id=
 *    (maks 50 ID per panggilan = 1 unit) dan balasan barunya diambil.
 * 4. Pesan baru disimpan (duplikat dilewati), lalu dianalisis.
 *
 * Komentar milik kreator sendiri tidak pernah dianalisis.
 */
import { normalisasi } from "@judolguard/core";
import type { KomentarYT, ThreadYT } from "@judolguard/youtube";
import { analisisPesan } from "./analisis.js";
import type { DepsWorker } from "./deps.js";
import { tanganiGalatChannel, type JenisGalat } from "./galat-channel.js";
import type { ChannelPindai, PesanBaru, ThreadDisimpan } from "./repo.js";

export interface HasilPindai {
  channelId: string;
  /** false bila berhenti di tengah (kuota/izin/galat). Watermark tidak dimajukan. */
  tuntas: boolean;
  thread: number;
  pesanBaru: number;
  keputusan: number;
  antre: number;
  galat: JenisGalat | null;
}

function keWaktu(s: string | null): number {
  return s ? Date.parse(s) : 0;
}

export function kePesanBaru(channel: ChannelPindai, k: KomentarYT): PesanBaru | null {
  if (!k.teks.trim()) return null;
  // Jangan pernah memoderasi komentar pemilik channel.
  if (k.penulisChannelId && k.penulisChannelId === channel.ytChannelId) return null;
  const n = normalisasi(k.teks);
  return {
    channelId: channel.id,
    sumber: "komentar",
    ytId: k.id,
    ytParentId: k.parentId,
    ytVideoId: k.videoId,
    authorChannelId: k.penulisChannelId,
    authorNama: k.penulisNama,
    authorHandle: k.penulisHandle,
    authorAvatarUrl: k.penulisAvatar,
    teksAsli: k.teks,
    teksNormal: n.normal,
    jejak: n.jejak,
    publishedAt: k.publishedAt,
  };
}

export async function pindaiKomentar(deps: DepsWorker, channelId: string): Promise<HasilPindai> {
  const { repo, opsi, log } = deps;
  const hasil: HasilPindai = { channelId, tuntas: false, thread: 0, pesanBaru: 0, keputusan: 0, antre: 0, galat: null };
  const channel = await repo.ambilChannel(channelId);
  if (!channel || channel.status !== "active") return hasil;

  const yt = deps.youtube(channelId);
  const sekarang = deps.sekarang();
  const komentar: KomentarYT[] = [];
  const threadDisimpan: ThreadDisimpan[] = [];
  const perluBalasan: ThreadYT[] = [];
  let cursorBaru = channel.cursorKomentar;
  let recheckAt: Date | null = null;

  try {
    // --- 1. thread baru sejak watermark ---
    const batasWaktu = channel.cursorKomentar ? keWaktu(channel.cursorKomentar) - opsi.tumpangTindihMenit * 60_000 : null;
    const maksHalaman = channel.cursorKomentar ? opsi.maksHalaman : opsi.maksHalamanAwal;
    let pageToken: string | undefined;
    let terbaru = keWaktu(channel.cursorKomentar);
    for (let hal = 0; hal < maksHalaman; hal++) {
      const r = await yt.daftarThread({ ytChannelId: channel.ytChannelId, pageToken });
      let lewatWatermark = false;
      for (const t of r.thread) {
        const terbit = keWaktu(t.teratas.publishedAt);
        if (batasWaktu !== null && terbit < batasWaktu) {
          lewatWatermark = true;
          continue;
        }
        terbaru = Math.max(terbaru, terbit);
        komentar.push(t.teratas, ...t.balasan);
        threadDisimpan.push({
          id: t.id,
          videoId: t.videoId,
          publishedAt: t.teratas.publishedAt,
          totalReplyCount: t.totalReplyCount,
          balasanTerperiksa: t.balasan.length,
        });
        if (t.totalReplyCount > t.balasan.length) perluBalasan.push(t);
      }
      hasil.thread += r.thread.length;
      if (lewatWatermark || !r.nextPageToken) break;
      pageToken = r.nextPageToken;
      if (hal === maksHalaman - 1) log.peringatan("batas halaman tercapai sebelum watermark", { channelId, maksHalaman });
    }
    if (terbaru > 0) cursorBaru = new Date(terbaru).toISOString();

    // --- 2. balasan lengkap untuk thread baru yang balasannya lebih dari 5 ---
    for (const t of perluBalasan) komentar.push(...(await ambilBalasan(deps, channelId, t.id)));

    // --- 3. cek ulang thread lama yang mungkin mendapat balasan baru ---
    const terakhirCek = keWaktu(channel.lastThreadRecheckAt);
    if (sekarang.getTime() - terakhirCek >= opsi.intervalCekUlangMenit * 60_000) {
      komentar.push(...(await cekUlangThread(deps, channel, new Set(threadDisimpan.map((t) => t.id)))));
      recheckAt = sekarang;
    }
    hasil.tuntas = true;
  } catch (e) {
    hasil.galat = await tanganiGalatChannel(deps, channelId, e, "pindai_komentar");
  }

  // Simpan apa pun yang sudah terkumpul, termasuk bila berhenti di tengah. Bila tuntas, semua
  // balasan thread baru sudah diambil; bila tidak, cek ulang berikutnya yang akan melengkapinya.
  if (hasil.tuntas) for (const t of threadDisimpan) t.balasanTerperiksa = t.totalReplyCount;
  await repo.simpanThread(channelId, threadDisimpan);
  // Setelah pemindaian pertama, komentar lama yang tidak ada di database berarti sudah pernah
  // diproses lalu terhapus oleh pembersihan 30 hari. Jangan dianalisis ulang: komentar yang dulu
  // dipulihkan kreator bisa tersembunyi lagi, dan Jev dibayar dua kali. (Keputusan 0005)
  const batasUmur = channel.cursorKomentar ? sekarang.getTime() - opsi.batasUmurKomentarHari * 86_400_000 : null;
  const unik = new Map<string, PesanBaru>();
  for (const k of komentar) {
    if (batasUmur !== null && keWaktu(k.publishedAt) < batasUmur) continue;
    const p = kePesanBaru(channel, k);
    if (p) unik.set(p.ytId, p);
  }
  const idBaru = await repo.simpanPesan([...unik.values()]);
  hasil.pesanBaru = idBaru.length;

  if (hasil.tuntas || recheckAt) {
    await repo.catatPollKomentar(channelId, { cursor: hasil.tuntas ? cursorBaru : channel.cursorKomentar, recheckAt });
  }

  if (idBaru.length > 0) {
    await lengkapiJudulVideo(deps, channelId, [...unik.values()].map((p) => p.ytVideoId));
    const a = await analisisPesan(deps, idBaru);
    hasil.keputusan = a.keputusan;
    hasil.antre = a.antre;
  }
  log.info("pindai komentar selesai", { ...hasil });
  return hasil;
}

export async function ambilBalasan(deps: DepsWorker, channelId: string, parentId: string): Promise<KomentarYT[]> {
  const yt = deps.youtube(channelId);
  const semua: KomentarYT[] = [];
  let pageToken: string | undefined;
  for (let hal = 0; hal < deps.opsi.maksHalamanBalasan; hal++) {
    const r = await yt.daftarBalasan({ parentId, pageToken });
    semua.push(...r.komentar);
    if (!r.nextPageToken) break;
    pageToken = r.nextPageToken;
  }
  return semua;
}

async function cekUlangThread(deps: DepsWorker, channel: ChannelPindai, sudahDiambil: Set<string>): Promise<KomentarYT[]> {
  const { repo, opsi } = deps;
  const sejak = new Date(deps.sekarang().getTime() - opsi.cekUlangHari * 86_400_000);
  const kandidat = (await repo.threadUntukDicek(channel.id, sejak, opsi.maksThreadCekUlang)).filter((t) => !sudahDiambil.has(t.id));
  const yt = deps.youtube(channel.id);
  const hasil: KomentarYT[] = [];
  for (let i = 0; i < kandidat.length; i += 50) {
    const potong = kandidat.slice(i, i + 50);
    const tersimpan = new Map(potong.map((t) => [t.id, t]));
    const segar = await yt.threadMenurutId(potong.map((t) => t.id));
    const berubah: ThreadDisimpan[] = [];
    for (const t of segar) {
      const lama = tersimpan.get(t.id);
      if (!lama || t.totalReplyCount <= lama.balasanTerperiksa) continue;
      // Thread membawa <=5 balasan; ambil semuanya bila kurang.
      const balasan = t.totalReplyCount > t.balasan.length ? await ambilBalasan(deps, channel.id, t.id) : t.balasan;
      hasil.push(...balasan);
      berubah.push({
        id: t.id,
        videoId: t.videoId,
        publishedAt: t.teratas.publishedAt,
        totalReplyCount: t.totalReplyCount,
        balasanTerperiksa: t.totalReplyCount,
      });
    }
    if (berubah.length) await repo.simpanThread(channel.id, berubah);
  }
  return hasil;
}

async function lengkapiJudulVideo(deps: DepsWorker, channelId: string, ids: Array<string | null>): Promise<void> {
  const unik = [...new Set(ids.filter((x): x is string => !!x))];
  if (unik.length === 0) return;
  const ada = await deps.repo.judulVideo(unik);
  const kurang = unik.filter((id) => !ada.has(id));
  try {
    for (let i = 0; i < kurang.length; i += 50) {
      const v = await deps.youtube(channelId).daftarVideo(kurang.slice(i, i + 50));
      await deps.repo.simpanVideo(channelId, v);
    }
  } catch (e) {
    // Judul video hanya konteks tambahan untuk Jev; analisis tetap jalan tanpanya.
    deps.log.peringatan("gagal mengambil judul video", { channelId, galat: e as Error });
  }
}
