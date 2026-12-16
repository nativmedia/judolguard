import type { Metadata } from "next";
import { z } from "zod";
import { Inbox } from "lucide-react";
import { Card } from "@/components/ui/card";
import { DaftarReview } from "@/components/daftar-review";
import { Paginasi } from "@/components/paginasi";
import { butuhChannelSiap, labelAlasan } from "@/lib/konteks";

export const metadata: Metadata = { title: "Antrean review" };

const Query = z.object({ halaman: z.coerce.number().int().min(1).max(10_000).catch(1) });

export default async function HalamanReview({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = Query.parse(await searchParams);
  const { data, aktif } = await butuhChannelSiap();
  const hasil = await data.antreanReview(aktif.id, { halaman: q.halaman, perHalaman: 50 });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Antrean review</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Komentar yang belum pasti promosi judol. <strong className="font-medium text-foreground">Setujui</strong> membiarkannya tampil,{" "}
          <strong className="font-medium text-foreground">Hapus</strong> menyembunyikannya (bisa dipulihkan), dan{" "}
          <strong className="font-medium text-foreground">Hapus + Ban</strong> menolaknya permanen sekaligus memblokir penulisnya.
        </p>
      </div>

      <Card className="overflow-hidden">
        {hasil.item.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-5 py-16 text-center">
            <Inbox className="size-8 text-muted-foreground" />
            <p className="font-medium">Antrean kosong</p>
            <p className="text-sm text-muted-foreground">Semua komentar yang meragukan sudah Anda tinjau.</p>
          </div>
        ) : (
          <DaftarReview item={hasil.item} labelAlasan={labelAlasan(hasil.item)} />
        )}
        <Paginasi halaman={hasil.halaman} perHalaman={hasil.perHalaman} total={hasil.total} href={(h) => `/review?halaman=${h}`} />
      </Card>
    </div>
  );
}
