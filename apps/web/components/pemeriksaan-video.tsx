import Link from "next/link";
import { ChevronRight, CirclePlay, ExternalLink, Loader2 } from "lucide-react";
import type { Pemeriksaan } from "@/lib/data/tipe";
import { angka, relatif } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

type VarianLencana = "default" | "secondary" | "outline" | "destructive" | "warning" | "success";

export function statusPemeriksaan(p: Pick<Pemeriksaan, "status">): { label: string; varian: VarianLencana } {
  switch (p.status) {
    case "antre":
      return { label: "Menunggu giliran", varian: "secondary" };
    case "berjalan":
      return { label: "Sedang diperiksa", varian: "secondary" };
    case "gagal":
      return { label: "Gagal", varian: "destructive" };
    default:
      return { label: "Selesai", varian: "success" };
  }
}

export function tautanYouTube(ytVideoId: string, komentarId?: string): string {
  const q = new URLSearchParams({ v: ytVideoId, ...(komentarId ? { lc: komentarId } : {}) });
  return `https://www.youtube.com/watch?${q}`;
}

/** Halaman hasil: video sendiri ke Riwayat aksi yang disaring per video, video lain ke laporan. */
export function tautanHasil(p: Pick<Pemeriksaan, "id" | "ytVideoId" | "milikSendiri">): string {
  return p.milikSendiri ? `/aksi?video=${encodeURIComponent(p.ytVideoId)}` : `/cek-video/${p.id}`;
}

export function GambarVideo({ url, className }: { url: string | null; className?: string }) {
  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt=""
        referrerPolicy="no-referrer"
        className={cn("aspect-video w-28 shrink-0 self-start rounded-md bg-muted object-cover sm:w-36", className)}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={cn("flex aspect-video w-28 shrink-0 items-center justify-center self-start rounded-md bg-muted sm:w-36", className)}
    >
      <CirclePlay className="size-6 text-muted-foreground" />
    </span>
  );
}

function Angka({ nilai, label, sorot }: { nilai: number; label: string; sorot?: "judol" | "review" }) {
  return (
    <span>
      <strong
        className={cn(
          "font-semibold tabular-nums",
          sorot === "judol" && nilai > 0 ? "text-destructive" : "text-foreground",
        )}
      >
        {angka(nilai)}
      </strong>{" "}
      {label}
    </span>
  );
}

/** Ringkasan angka hasil pemeriksaan, dipakai di daftar dan di halaman laporan. */
export function RingkasanPemeriksaan({ p }: { p: Pemeriksaan }) {
  if (p.status === "antre" || p.status === "berjalan") {
    return (
      <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
        <Loader2 className="size-3.5 animate-spin" />
        {p.status === "antre" ? "Menunggu giliran diperiksa…" : "Membaca dan menganalisis komentar…"}
      </p>
    );
  }
  if (p.status === "gagal" && p.komentarDibaca === 0) return null;
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">
      <Angka nilai={p.komentarDibaca} label="komentar dibaca" />
      {p.milikSendiri && p.komentarBaru > 0 ? <Angka nilai={p.komentarBaru} label="baru dianalisis" /> : null}
      {p.milikSendiri !== null ? (
        <>
          <Angka nilai={p.judol} label="terdeteksi judol" sorot="judol" />
          <Angka nilai={p.review} label={p.milikSendiri ? "menunggu review" : "perlu dicek"} />
        </>
      ) : null}
    </div>
  );
}

export function ItemPemeriksaan({ p }: { p: Pemeriksaan }) {
  const st = statusPemeriksaan(p);
  const selesai = p.status === "selesai" || (p.status === "gagal" && p.komentarDibaca > 0);
  return (
    <li className="flex gap-3 px-4 py-4 sm:gap-4 sm:px-5">
      <GambarVideo url={p.thumbnailUrl} />
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Badge variant={st.varian}>{st.label}</Badge>
          {p.milikSendiri === true ? <Badge variant="outline">Video Anda</Badge> : null}
          {p.milikSendiri === false ? <Badge variant="outline">Channel lain · laporan saja</Badge> : null}
          <time className="text-xs text-muted-foreground" dateTime={p.createdAt}>
            {relatif(p.createdAt)}
          </time>
        </div>
        <p className="line-clamp-2 font-medium break-words">{p.judulVideo ?? `Video ${p.ytVideoId}`}</p>
        <RingkasanPemeriksaan p={p} />
        {p.galat ? <p className="rounded-md bg-destructive/8 px-2.5 py-1.5 text-xs text-destructive">{p.galat}</p> : null}
        {p.terpotong && p.status !== "gagal" ? (
          <p className="text-xs text-muted-foreground">Komentarnya sangat banyak, jadi yang dibaca hanya komentar terbaru.</p>
        ) : null}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-0.5 text-sm">
          {selesai && p.milikSendiri !== null ? (
            <Link href={tautanHasil(p)} className="flex items-center gap-0.5 font-medium text-primary hover:underline">
              {p.milikSendiri ? "Lihat di Riwayat aksi" : "Lihat laporan"}
              <ChevronRight className="size-4" />
            </Link>
          ) : null}
          <a
            href={tautanYouTube(p.ytVideoId)}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 text-muted-foreground hover:text-foreground"
          >
            Buka di YouTube <ExternalLink className="size-3" />
          </a>
        </div>
      </div>
    </li>
  );
}
