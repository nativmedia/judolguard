import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, CornerDownRight, ExternalLink, Info, ShieldCheck } from "lucide-react";
import { LABEL_ALASAN } from "@judolguard/db";
import { AvatarChannel } from "@/components/avatar";
import { GambarVideo, RingkasanPemeriksaan, statusPemeriksaan, tautanHasil, tautanYouTube } from "@/components/pemeriksaan-video";
import { SegarkanOtomatis } from "@/components/segarkan-otomatis";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import type { ItemLaporanVideo } from "@/lib/data/tipe";
import { persen, relatif, tanggalWaktu } from "@/lib/format";
import { butuhChannelSiap } from "@/lib/konteks";
import { UuidSchema } from "@/lib/validasi";

export const metadata: Metadata = { title: "Laporan video" };

function ItemLaporan({ it, ytVideoId }: { it: ItemLaporanVideo; ytVideoId: string }) {
  return (
    <li className="flex gap-3 px-4 py-4 sm:px-5">
      <AvatarChannel nama={it.penulisNama} url={null} className="mt-0.5" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <span className="max-w-[16rem] truncate font-medium">{it.penulisNama || "Tanpa nama"}</span>
          {it.penulisHandle ? <span className="max-w-[12rem] truncate text-muted-foreground">{it.penulisHandle}</span> : null}
          {it.publishedAt ? (
            <>
              <span className="text-muted-foreground">·</span>
              <time className="text-muted-foreground" dateTime={it.publishedAt}>
                {relatif(it.publishedAt)}
              </time>
            </>
          ) : null}
          <Badge variant={it.hasil === "judol" ? "destructive" : "warning"} className="ml-auto sm:ml-0">
            {it.hasil === "judol" ? "Promosi judol" : "Perlu dicek"}
          </Badge>
        </div>
        <p className="mt-1.5 text-[15px] leading-relaxed break-words whitespace-pre-line">{it.teks}</p>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted-foreground">
          {it.ytParentId ? (
            <span className="flex items-center gap-1">
              <CornerDownRight className="size-3.5" /> Balasan
            </span>
          ) : null}
          {it.promosi != null ? (
            <span title="Probabilitas komentar ini mempromosikan judi online, menurut Jev">
              Promosi judol <strong className="font-semibold text-foreground tabular-nums">{persen(it.promosi)}</strong>
            </span>
          ) : null}
          <a
            href={tautanYouTube(ytVideoId, it.ytCommentId)}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 hover:text-foreground"
          >
            Buka di YouTube <ExternalLink className="size-3" />
          </a>
        </div>
        {it.alasan.length > 0 ? (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {it.alasan.map((a) => (
              <Badge key={a} variant="secondary" className="font-normal">
                {LABEL_ALASAN[a] ?? a}
              </Badge>
            ))}
          </div>
        ) : null}
      </div>
    </li>
  );
}

export default async function HalamanLaporanVideo({ params }: { params: Promise<{ id: string }> }) {
  const id = UuidSchema.safeParse((await params).id);
  if (!id.success) notFound();
  const { data, aktif } = await butuhChannelSiap();
  const p = await data.pemeriksaan(aktif.id, id.data);
  if (!p) notFound();
  // Video sendiri tidak punya laporan terpisah: hasilnya ada di Riwayat aksi.
  if (p.milikSendiri) redirect(tautanHasil(p));
  const item = p.status === "antre" || p.status === "berjalan" ? [] : await data.laporanVideo(aktif.id, p.id);
  const st = statusPemeriksaan(p);
  const berjalan = p.status === "antre" || p.status === "berjalan";

  return (
    <div className="space-y-5">
      <Link href="/cek-video" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Cek video
      </Link>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <GambarVideo url={p.thumbnailUrl} className={p.thumbnailUrl ? "w-full sm:w-56" : "hidden sm:flex sm:w-56"} />
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={st.varian}>{st.label}</Badge>
            <Badge variant="outline">Channel lain · laporan saja</Badge>
          </div>
          <h1 className="text-xl font-semibold tracking-tight break-words">{p.judulVideo ?? `Video ${p.ytVideoId}`}</h1>
          <RingkasanPemeriksaan p={p} />
          <p className="text-xs text-muted-foreground">
            Diperiksa {tanggalWaktu(p.selesaiAt ?? p.createdAt)} WIB ·{" "}
            <a
              href={tautanYouTube(p.ytVideoId)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 hover:text-foreground"
            >
              Buka video <ExternalLink className="size-3" />
            </a>
          </p>
        </div>
      </div>

      <Alert variant="info">
        <Info />
        <AlertTitle>Komentar ini tidak bisa disembunyikan dari JudolGuard</AlertTitle>
        <AlertDescription>
          <p>
            Video ini milik channel lain, dan YouTube hanya mengizinkan pemilik channel memoderasi komentarnya. Anda bisa melaporkan
            komentar spam lewat menu ⋮ di samping komentar, lalu pilih Laporkan, atau beri tahu pemilik channel.
          </p>
        </AlertDescription>
      </Alert>

      {p.galat ? (
        <Alert variant="destructive">
          <Info />
          <AlertTitle>Pemeriksaan gagal</AlertTitle>
          <AlertDescription>
            <p>{p.galat}</p>
          </AlertDescription>
        </Alert>
      ) : null}

      {!berjalan && (p.status === "selesai" || p.komentarDibaca > 0) ? (
        <Card className="overflow-hidden">
          {item.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-5 py-14 text-center">
              <ShieldCheck className="size-8 text-success" />
              <p className="font-medium">Tidak ada komentar judol</p>
              <p className="text-sm text-muted-foreground">Dari komentar yang dibaca, tidak ada yang terdeteksi promosi judi online.</p>
            </div>
          ) : (
            <ul className="divide-y">
              {item.map((it) => (
                <ItemLaporan key={it.ytCommentId} it={it} ytVideoId={p.ytVideoId} />
              ))}
            </ul>
          )}
          {p.terpotong ? (
            <p className="border-t px-4 py-3 text-xs text-muted-foreground sm:px-5">
              Hasil ini belum mencakup semua komentar: satu pemeriksaan membaca paling banyak 300 komentar terbaru, dan untuk
              video channel lain hanya 5 balasan pertama di tiap komentar.
            </p>
          ) : null}
        </Card>
      ) : null}
      {berjalan ? <SegarkanOtomatis /> : null}
    </div>
  );
}
