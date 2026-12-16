/**
 * Analisis pesan yang sudah disimpan: normalisasi -> pra-filter -> Jev -> kebijakan,
 * lalu simpan keputusannya. Keputusan "hapus" yang perlu dieksekusi masuk status "antre"
 * dan dikerjakan eksekutor (eksekutor.ts).
 *
 * Status YouTube yang dipasang (Keputusan 0001):
 *   hapus      -> heldForReview (masih bisa dipulihkan)
 *   hapus_ban  -> rejected + banAuthor (permanen, hanya dari Ban/Hapus+Ban/auto-ban)
 */
import { analisis, JevError, type PengaturanKebijakan } from "@judolguard/core";
import { keAturanKata, keKebijakan, VERSI_KEBIJAKAN, type StatusKeputusan, type StatusYouTube } from "@judolguard/db";
import type { DepsWorker } from "./deps.js";
import type { KonteksChannel, PesanAnalisis } from "./repo.js";

export interface HasilAnalisisBatch {
  keputusan: number;
  antre: number;
  gagal: number;
}

export interface KonteksSiap {
  pengaturan: PengaturanKebijakan;
  aktif: boolean;
  aturan: ReturnType<typeof keAturanKata>[];
  allow: Set<string>;
  block: Set<string>;
  pakaiBawaan: boolean;
}

export function siapkan(k: KonteksChannel): KonteksSiap {
  return {
    pengaturan: keKebijakan(k.pengaturan),
    aktif: k.pengaturan.aktif,
    aturan: k.aturanKata.map(keAturanKata),
    allow: new Set(k.penulisAllow),
    block: new Set(k.penulisBlock),
    pakaiBawaan: k.pengaturan.pakai_aturan_bawaan,
  };
}

/** Jalankan fn untuk tiap item dengan konkurensi terbatas. */
export async function denganKonkurensi<T>(items: T[], n: number, fn: (x: T) => Promise<void>): Promise<void> {
  let i = 0;
  const pekerja = Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) {
      const x = items[i++]!;
      await fn(x);
    }
  });
  await Promise.all(pekerja);
}

export function statusAwal(aksi: string, eksekusi: boolean): { status: StatusKeputusan; targetYt: StatusYouTube | null; ban: boolean } {
  if (aksi === "review") return { status: "menunggu_review", targetYt: null, ban: false };
  if ((aksi === "hapus" || aksi === "hapus_ban") && eksekusi) {
    return aksi === "hapus_ban"
      ? { status: "antre", targetYt: "rejected", ban: true }
      : { status: "antre", targetYt: "heldForReview", ban: false };
  }
  return { status: "tercatat", targetYt: null, ban: false };
}

export async function analisisPesan(deps: DepsWorker, messageIds: string[]): Promise<HasilAnalisisBatch> {
  const pesan = await deps.repo.pesanUntukAnalisis(messageIds);
  return analisisDaftar(deps, pesan);
}

export async function analisisDaftar(deps: DepsWorker, pesan: PesanAnalisis[]): Promise<HasilAnalisisBatch> {
  const { repo, log } = deps;
  const hasil: HasilAnalisisBatch = { keputusan: 0, antre: 0, gagal: 0 };
  const konteks = new Map<string, KonteksSiap | null>();
  let galatJevDicatat = false;

  // Pesan dari penulis yang sama diproses berurutan agar hitungan pelanggaran (auto-ban) tepat.
  const perPenulis = new Map<string, PesanAnalisis[]>();
  for (const p of pesan) {
    const kunci = `${p.channelId}:${p.authorChannelId ?? p.id}`;
    perPenulis.set(kunci, [...(perPenulis.get(kunci) ?? []), p]);
  }

  await denganKonkurensi([...perPenulis.values()], deps.opsi.jevKonkurensi, async (kelompok) => {
    for (const p of kelompok) {
      if (!konteks.has(p.channelId)) {
        const k = await repo.ambilKonteks(p.channelId);
        konteks.set(p.channelId, k ? siapkan(k) : null);
      }
      const ctx = konteks.get(p.channelId);
      if (!ctx || !ctx.aktif) continue;

      try {
        const pelanggaran = p.authorChannelId ? await repo.jumlahPelanggaran(p.channelId, p.authorChannelId) : 0;
        const h = await analisis(
          {
            jenis: p.sumber,
            teks: p.teksAsli,
            penulis: { namaTampilan: p.authorNama, handle: p.authorHandle },
            judulVideo: p.judulVideo,
            penulisId: p.authorChannelId,
          },
          {
            klien: deps.jev,
            pengaturan: ctx.pengaturan,
            aturan: ctx.aturan,
            penulisAllowlist: ctx.allow,
            penulisBlocklist: ctx.block,
            pakaiAturanBawaan: ctx.pakaiBawaan,
            pelanggaranSebelumnya: pelanggaran,
          },
        );
        const k = h.keputusan;
        const s = statusAwal(k.aksi, k.eksekusi);
        await repo.simpanKeputusan({
          messageId: p.id,
          channelId: p.channelId,
          authorChannelId: p.authorChannelId,
          prafilter: h.prafilter.tanda,
          model: h.skor?.model ?? null,
          jawaban: h.skor?.mentah ?? null,
          promosi: h.skor?.promosi ?? null,
          membahas: h.skor?.membahas ?? null,
          kategori: h.skor?.kategori ?? null,
          kategoriProb: h.skor?.kategoriProb ?? null,
          namaAkun: h.skor?.namaAkun ?? null,
          versiKebijakan: VERSI_KEBIJAKAN,
          mode: ctx.pengaturan.mode,
          aksiKebijakan: k.aksiKebijakan,
          aksi: k.aksi,
          alasan: k.alasan,
          eksekusi: k.eksekusi,
          status: s.status,
          targetYt: s.targetYt,
          banPenulis: s.ban,
          hitungPelanggaran: k.hitungPelanggaran && !!p.authorChannelId,
          usage: h.skor
            ? { model: h.skor.model, inputTokens: h.skor.usage.input_tokens, outputTokens: h.skor.usage.output_tokens }
            : null,
        });
        hasil.keputusan++;
        if (s.status === "antre") hasil.antre++;
      } catch (e) {
        hasil.gagal++;
        // Pesan tetap tersimpan tanpa keputusan; analisis-tertunda akan mencobanya lagi.
        if (!galatJevDicatat) {
          galatJevDicatat = true;
          const kode = e instanceof JevError ? `jev_${e.status ?? "jaringan"}` : (e as Error)?.name ?? null;
          await repo.catatError(p.channelId, "analisis", kode, (e as Error)?.message ?? String(e));
        }
        log.peringatan("analisis gagal", { messageId: p.id, galat: e as Error });
      }
    }
  });
  return hasil;
}
