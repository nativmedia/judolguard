import Link from "next/link";
import type { Metadata } from "next";
import { AlertTriangle, ArrowRight, EyeOff, FlaskConical, Inbox, Radio, RefreshCw, ScanSearch, ShieldCheck } from "lucide-react";
import { LABEL_MODE } from "@judolguard/db";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { GrafikHarian } from "@/components/grafik-harian";
import { ItemKomentar } from "@/components/item-komentar";
import { KartuStat } from "@/components/kartu-stat";
import { angka, hariIniWib, relatif } from "@/lib/format";
import { butuhChannelSiap, labelAlasan } from "@/lib/konteks";

export const metadata: Metadata = { title: "Dasbor" };

const PESAN_STATUS: Record<string, string> = {
  revoked: "Izin YouTube untuk channel ini dicabut atau kedaluwarsa. Pemindaian berhenti sampai Anda menghubungkan ulang.",
  no_permission: "Akun yang dihubungkan tidak punya izin mengelola komentar channel ini.",
  error: "Terjadi masalah dengan channel ini. Coba hubungkan ulang.",
};

export default async function HalamanDasbor({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { data, aktif } = await butuhChannelSiap();
  const [stat, terbaru, review, setelan] = await Promise.all([
    data.statistik(aktif.id, 30),
    data.keputusan(aktif.id, { filter: "semua", halaman: 1, perHalaman: 5 }),
    data.antreanReview(aktif.id, { halaman: 1, perHalaman: 1 }),
    data.pengaturan(aktif.id),
  ]);

  const hariIni = stat.find((s) => s.hari === hariIniWib()) ?? null;
  const total30 = stat.reduce(
    (a, s) => ({ diperiksa: a.diperiksa + s.diperiksa, disembunyikan: a.disembunyikan + s.disembunyikan, dipulihkan: a.dipulihkan + s.dipulihkan }),
    { diperiksa: 0, disembunyikan: 0, dipulihkan: 0 },
  );
  const dryRun = setelan?.mode === "dry_run";
  const label = labelAlasan(terbaru.item);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{aktif.judul}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            {setelan ? <Badge variant={dryRun ? "warning" : "default"}>{LABEL_MODE[setelan.mode]}</Badge> : null}
            {setelan && !setelan.aktif ? <Badge variant="destructive">Perlindungan dimatikan</Badge> : null}
            <span className="flex items-center gap-1">
              <RefreshCw className="size-3.5" /> Pemindaian terakhir {relatif(aktif.pindaiTerakhir)}
            </span>
          </p>
        </div>
        <Button variant="outline" asChild>
          <Link href="/pengaturan">Atur perlindungan</Link>
        </Button>
      </div>

      {sp.baru ? (
        <Alert variant="info">
          <ShieldCheck />
          <AlertTitle>Channel terhubung. JudolGuard mulai bekerja.</AlertTitle>
          <AlertDescription>
            Komentar baru diperiksa setiap beberapa menit. Hasil pertama biasanya muncul dalam 5 menit.
          </AlertDescription>
        </Alert>
      ) : null}

      {aktif.status !== "active" ? (
        <Alert variant="destructive">
          <AlertTriangle />
          <AlertTitle>Channel perlu dihubungkan ulang</AlertTitle>
          <AlertDescription>
            <p>{aktif.statusPesan ?? PESAN_STATUS[aktif.status]}</p>
            <Button size="sm" className="mt-1" asChild>
              <a href="/api/youtube/hubungkan">Hubungkan ulang</a>
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {dryRun ? (
        <Alert variant="warning">
          <FlaskConical />
          <AlertTitle>Mode uji coba aktif</AlertTitle>
          <AlertDescription>
            <p>
              JudolGuard hanya mencatat komentar yang <em>akan</em> disembunyikan. Tidak ada yang diubah di YouTube. Periksa hasilnya di{" "}
              <Link href="/aksi?filter=dry_run" className="font-medium text-foreground underline underline-offset-4">
                riwayat uji coba
              </Link>
              , lalu nyalakan hapus otomatis di Pengaturan bila sudah yakin.
            </p>
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KartuStat
          judul="Diperiksa hari ini"
          nilai={angka(hariIni?.diperiksa ?? 0)}
          keterangan={`${angka(total30.diperiksa)} dalam 30 hari`}
          ikon={ScanSearch}
        />
        {dryRun ? (
          <KartuStat
            judul="Akan disembunyikan (uji coba)"
            nilai={angka(hariIni?.dryRun ?? 0)}
            keterangan="Hari ini, belum dieksekusi"
            ikon={FlaskConical}
            href="/aksi?filter=dry_run"
          />
        ) : (
          <KartuStat
            judul="Disembunyikan hari ini"
            nilai={angka(hariIni?.disembunyikan ?? 0)}
            keterangan={`${angka(total30.disembunyikan)} dalam 30 hari`}
            ikon={EyeOff}
            href="/aksi?filter=disembunyikan"
          />
        )}
        <KartuStat
          judul="Menunggu review"
          nilai={angka(review.total)}
          keterangan={review.total > 0 ? "Butuh keputusan Anda" : "Tidak ada antrean"}
          ikon={Inbox}
          href="/review"
          sorot={review.total > 0}
        />
        <KartuStat
          judul="Dipulihkan (30 hari)"
          nilai={angka(total30.dipulihkan)}
          keterangan="Salah sembunyi yang Anda kembalikan"
          ikon={RefreshCw}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>30 hari terakhir</CardTitle>
            <CardDescription>Komentar spam yang disembunyikan per hari (WIB).</CardDescription>
          </CardHeader>
          <CardContent>
            {stat.length === 0 ? (
              <p className="py-16 text-center text-sm text-muted-foreground">Belum ada data. Grafik muncul setelah pemindaian pertama.</p>
            ) : (
              <GrafikHarian data={stat.map((s) => ({ hari: s.hari, diperiksa: s.diperiksa, disembunyikan: s.disembunyikan, dryRun: s.dryRun }))} />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Radio className="size-4 text-primary" /> Live yang dipantau
            </CardTitle>
            <CardDescription>Live chat diperiksa per pesan selama siaran berlangsung.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="rounded-lg border border-dashed p-4 text-center text-muted-foreground">
              Tidak ada live yang sedang berlangsung.
            </div>
            <p className="text-xs text-muted-foreground">
              Pemantauan live chat {setelan?.pantau_live ? "akan aktif" : "dimatikan"} untuk channel ini. Fitur ini hadir di tahap
              berikutnya.
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <div className="grid gap-1.5">
            <CardTitle>Aksi terbaru</CardTitle>
            <CardDescription>Komentar yang ditandai JudolGuard.</CardDescription>
          </div>
          <Button variant="ghost" size="sm" asChild>
            <Link href="/aksi">
              Semua <ArrowRight />
            </Link>
          </Button>
        </CardHeader>
        {terbaru.item.length === 0 ? (
          <CardContent>
            <p className="py-8 text-center text-sm text-muted-foreground">Belum ada komentar yang ditandai. Bagus!</p>
          </CardContent>
        ) : (
          <ul className="divide-y border-t">
            {terbaru.item.map((it) => (
              <ItemKomentar key={it.id} item={it} labelAlasan={label[it.id] ?? []} />
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
