import Link from "next/link";
import type { Metadata } from "next";
import { z } from "zod";
import { CirclePlay, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { ItemKomentar } from "@/components/item-komentar";
import { Paginasi } from "@/components/paginasi";
import { TombolAksiFeed } from "@/components/tombol-aksi";
import type { FilterFeed } from "@/lib/data/tipe";
import { butuhChannelSiap, labelAlasan } from "@/lib/konteks";
import { cn } from "@/lib/utils";
import { POLA_ID_VIDEO } from "@/lib/validasi";

export const metadata: Metadata = { title: "Riwayat aksi" };

const FILTER: { nilai: FilterFeed; label: string }[] = [
  { nilai: "semua", label: "Semua" },
  { nilai: "disembunyikan", label: "Disembunyikan" },
  { nilai: "dry_run", label: "Uji coba" },
  { nilai: "dipulihkan", label: "Dipulihkan" },
  { nilai: "gagal", label: "Gagal" },
  { nilai: "dibiarkan", label: "Dibiarkan" },
];

const Query = z.object({
  filter: z.enum(["semua", "disembunyikan", "dry_run", "dipulihkan", "gagal", "dibiarkan"]).catch("semua"),
  halaman: z.coerce.number().int().min(1).max(10_000).catch(1),
  video: z.string().regex(POLA_ID_VIDEO).optional().catch(undefined),
});

const KOSONG: Record<FilterFeed, string> = {
  semua: "Belum ada komentar yang ditandai.",
  disembunyikan: "Belum ada komentar yang disembunyikan.",
  dry_run: "Tidak ada catatan uji coba.",
  dipulihkan: "Belum ada komentar yang dipulihkan.",
  gagal: "Tidak ada aksi yang gagal.",
  dibiarkan: "Belum ada komentar yang diperiksa.",
};

export default async function HalamanAksi({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = Query.parse(await searchParams);
  const { data, aktif } = await butuhChannelSiap();
  const [hasil, judulVideo] = await Promise.all([
    data.keputusan(aktif.id, { filter: q.filter, halaman: q.halaman, perHalaman: 25, video: q.video }),
    q.video ? data.judulVideo(aktif.id, q.video) : null,
  ]);
  const label = labelAlasan(hasil.item);
  const tautan = (o: { filter?: FilterFeed; halaman?: number; video?: string | null }) => {
    const f = o.filter ?? q.filter;
    const v = o.video === undefined ? q.video : o.video;
    const sp = new URLSearchParams({
      ...(f !== "semua" ? { filter: f } : {}),
      ...(v ? { video: v } : {}),
      ...(o.halaman && o.halaman > 1 ? { halaman: String(o.halaman) } : {}),
    });
    return sp.size > 0 ? `/aksi?${sp}` : "/aksi";
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Riwayat aksi</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Komentar yang disembunyikan bisa dipulihkan kapan saja. Komentar yang dihapus permanen (ban) tidak bisa dipulihkan.
        </p>
      </div>

      {q.video ? (
        <div className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2 text-sm">
          <CirclePlay className="size-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate">
            Hanya komentar di video <strong className="font-medium">{judulVideo ?? q.video}</strong>
          </span>
          <Link
            href={tautan({ video: null })}
            className="flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <X className="size-3.5" /> Semua video
          </Link>
        </div>
      ) : null}

      <div className="flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Saring riwayat">
        {FILTER.map((f) => (
          <Link
            key={f.nilai}
            href={tautan({ filter: f.nilai })}
            role="tab"
            aria-selected={q.filter === f.nilai}
            className={cn(
              "shrink-0 rounded-full border px-3 py-1.5 text-sm transition-colors",
              q.filter === f.nilai
                ? "border-primary bg-primary text-primary-foreground"
                : "bg-card text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
          >
            {f.label}
          </Link>
        ))}
      </div>

      <Card className="overflow-hidden">
        {hasil.item.length === 0 ? (
          <p className="px-5 py-16 text-center text-sm text-muted-foreground">{KOSONG[q.filter]}</p>
        ) : (
          <ul className="divide-y">
            {hasil.item.map((it) => (
              <ItemKomentar key={it.id} item={it} labelAlasan={label[it.id] ?? []} aksi={<TombolAksiFeed item={it} />} />
            ))}
          </ul>
        )}
        <Paginasi
          halaman={hasil.halaman}
          perHalaman={hasil.perHalaman}
          total={hasil.total}
          href={(h) => tautan({ halaman: h })}
        />
      </Card>
    </div>
  );
}
