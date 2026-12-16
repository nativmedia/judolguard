import { CornerDownRight, ExternalLink, CirclePlay } from "lucide-react";
import type { ItemKeputusan } from "@/lib/data/tipe";
import { persen, relatif } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AvatarChannel } from "@/components/avatar";
import { Badge } from "@/components/ui/badge";

type VarianLencana = "default" | "secondary" | "outline" | "destructive" | "warning" | "success";

/** Status yang dilihat kreator, diturunkan dari status keputusan + status di YouTube. */
export function statusTampilan(it: Pick<ItemKeputusan, "status" | "statusYt" | "mode" | "aksiKebijakan" | "banPenulis">): {
  label: string;
  varian: VarianLencana;
} {
  if (it.status === "antre") return { label: "Sedang diproses", varian: "secondary" };
  if (it.status === "gagal") return { label: "Gagal", varian: "destructive" };
  if (it.status === "menunggu_review") return { label: "Menunggu review", varian: "warning" };
  if (it.status === "dipulihkan") return { label: "Dipulihkan", varian: "success" };
  if (it.statusYt === "rejected") return { label: it.banPenulis ? "Dihapus + penulis diban" : "Dihapus permanen", varian: "destructive" };
  if (it.statusYt === "heldForReview") return { label: "Disembunyikan", varian: "default" };
  if (it.status === "disetujui") return { label: "Disetujui", varian: "outline" };
  if (it.mode === "dry_run" && (it.aksiKebijakan === "hapus" || it.aksiKebijakan === "hapus_ban")) {
    return { label: "Uji coba: akan disembunyikan", varian: "warning" };
  }
  return { label: "Dibiarkan", varian: "outline" };
}

export function ItemKomentar({
  item,
  labelAlasan,
  aksi,
  pilih,
  className,
}: {
  item: ItemKeputusan;
  labelAlasan: string[];
  aksi?: React.ReactNode;
  pilih?: React.ReactNode;
  className?: string;
}) {
  const st = statusTampilan(item);
  const p = item.pesan;
  const tautan = p.ytVideoId
    ? `https://www.youtube.com/watch?v=${encodeURIComponent(p.ytVideoId)}&lc=${encodeURIComponent(p.ytId)}`
    : null;

  return (
    <li className={cn("flex gap-3 px-4 py-4 sm:px-5", className)}>
      {pilih ? <div className="pt-1.5">{pilih}</div> : null}
      <AvatarChannel nama={p.penulisNama} url={p.penulisAvatar} className="mt-0.5" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <span className="max-w-[16rem] truncate font-medium">{p.penulisNama || "Tanpa nama"}</span>
          {p.penulisHandle ? <span className="max-w-[12rem] truncate text-muted-foreground">{p.penulisHandle}</span> : null}
          <span className="text-muted-foreground">·</span>
          <time className="text-muted-foreground" dateTime={item.createdAt}>
            {relatif(item.createdAt)}
          </time>
          <Badge variant={st.varian} className="ml-auto sm:ml-0">
            {st.label}
          </Badge>
        </div>

        <p className="mt-1.5 text-[15px] leading-relaxed break-words whitespace-pre-line">{p.teks}</p>

        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted-foreground">
          {item.video ? (
            <span className="flex max-w-full items-center gap-1 truncate">
              {p.ytParentId ? <CornerDownRight className="size-3.5 shrink-0" /> : <CirclePlay className="size-3.5 shrink-0" />}
              <span className="truncate">
                {p.ytParentId ? "Balasan di " : ""}
                {item.video.judul}
              </span>
            </span>
          ) : null}
          {item.promosi != null ? (
            <span title="Probabilitas komentar ini mempromosikan judi online, menurut Jev">
              Promosi judol <strong className="font-semibold text-foreground tabular-nums">{persen(item.promosi)}</strong>
            </span>
          ) : null}
          {item.membahas != null && item.membahas >= 0.3 ? (
            <span title="Probabilitas komentar ini membahas judol (berita, kritik, cerita) tanpa mempromosikan">
              Membahas <strong className="font-semibold text-foreground tabular-nums">{persen(item.membahas)}</strong>
            </span>
          ) : null}
          {tautan ? (
            <a
              href={tautan}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 hover:text-foreground"
            >
              Buka di YouTube <ExternalLink className="size-3" />
            </a>
          ) : null}
        </div>

        {labelAlasan.length > 0 ? (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {labelAlasan.map((a) => (
              <Badge key={a} variant="secondary" className="font-normal">
                {a}
              </Badge>
            ))}
          </div>
        ) : null}

        {item.status === "gagal" && item.error ? (
          <p className="mt-2 rounded-md bg-destructive/8 px-2.5 py-1.5 text-xs text-destructive">{item.error}</p>
        ) : null}

        {aksi ? <div className="mt-3 flex flex-wrap gap-2">{aksi}</div> : null}
      </div>
    </li>
  );
}
