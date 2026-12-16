import type { Metadata } from "next";
import { ScanSearch } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormCekVideo } from "@/components/form-cek-video";
import { ItemPemeriksaan } from "@/components/pemeriksaan-video";
import { SegarkanOtomatis } from "@/components/segarkan-otomatis";
import { butuhChannelSiap } from "@/lib/konteks";

export const metadata: Metadata = { title: "Cek video" };

export default async function HalamanCekVideo() {
  const { data, aktif } = await butuhChannelSiap();
  const daftar = await data.daftarPemeriksaan(aktif.id, 20);
  const berjalan = daftar.some((p) => p.status === "antre" || p.status === "berjalan");

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Cek video</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Periksa semua komentar di satu video, termasuk video lama yang tidak lagi dipantau rutin.
        </p>
      </div>

      <Card>
        <CardContent className="pt-5">
          <FormCekVideo channelId={aktif.id} />
        </CardContent>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border bg-card px-4 py-3 text-sm">
          <p className="font-medium">Video dari channel Anda</p>
          <p className="mt-0.5 text-muted-foreground">
            Semua komentarnya diperiksa dan ditangani sesuai mode channel (
            {aktif.mode === "auto" ? "otomatis" : aktif.mode === "review" ? "review dulu" : "uji coba"}). Hasilnya masuk Riwayat aksi
            dan Review.
          </p>
        </div>
        <div className="rounded-lg border bg-card px-4 py-3 text-sm">
          <p className="font-medium">Video dari channel lain</p>
          <p className="mt-0.5 text-muted-foreground">
            Hanya laporan, maksimal 300 komentar terbaru. YouTube hanya mengizinkan pemilik channel menyembunyikan komentar.
          </p>
        </div>
      </div>

      <Card className="overflow-hidden">
        <CardHeader className="border-b pb-4">
          <CardTitle>Riwayat pemeriksaan</CardTitle>
          <CardDescription>Disimpan 30 hari.</CardDescription>
        </CardHeader>
        {daftar.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-5 py-14 text-center">
            <ScanSearch className="size-8 text-muted-foreground" />
            <p className="font-medium">Belum ada video yang diperiksa</p>
            <p className="text-sm text-muted-foreground">Tempel tautan video di atas untuk mulai.</p>
          </div>
        ) : (
          <ul className="divide-y">
            {daftar.map((p) => (
              <ItemPemeriksaan key={p.id} p={p} />
            ))}
          </ul>
        )}
      </Card>
      {berjalan ? <SegarkanOtomatis /> : null}
    </div>
  );
}
