import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, CheckCircle2, Eye, Lock, ShieldCheck, SquarePlay } from "lucide-react";
import { AvatarChannel } from "@/components/avatar";
import { OnboardingForm } from "@/components/onboarding-form";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { muatKonteks } from "@/lib/konteks";

export const metadata: Metadata = { title: "Mulai" };

const GALAT: Record<string, string> = {
  dibatalkan: "Anda membatalkan persetujuan di Google. Channel belum terhubung.",
  izin_kurang: "Izin mengelola YouTube tidak dicentang. Hubungkan lagi dan centang izin YouTube di layar Google.",
  tanpa_refresh: "Google tidak memberi akses jangka panjang. Hubungkan lagi dan setujui semua izin.",
  tanpa_channel: "Akun Google yang dipilih belum punya channel YouTube. Pilih akun (atau akun brand) yang memiliki channel.",
  milik_lain: "Channel ini sudah terhubung ke akun JudolGuard lain.",
  kuota: "Kuota YouTube API hari ini sedang habis. Coba lagi setelah pukul 15.00 WIB (14.00 WIB saat musim panas AS).",
  api_nonaktif:
    "YouTube Data API v3 belum diaktifkan di project Google Cloud aplikasi ini. Aktifkan di Google Cloud Console > APIs & Services > Library, lalu hubungkan lagi.",
  channel: "YouTube menolak akses ke channel ini (channel ditangguhkan atau akun tidak punya izin).",
  state: "Sesi penghubungan kedaluwarsa. Silakan ulangi.",
  sesi: "Sesi login berubah di tengah proses. Silakan ulangi.",
  token: "Gagal menukar kode dari Google. Silakan ulangi.",
  google: "Google mengembalikan galat. Silakan ulangi.",
  youtube: "Gagal membaca data channel dari YouTube. Silakan ulangi.",
  simpan: "Gagal menyimpan channel. Silakan ulangi.",
  demo: "Mode demo tidak terhubung ke Google. Siapkan Supabase dan Google OAuth untuk mencoba sungguhan.",
};

export default async function HalamanOnboarding({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { pengguna, aktif } = await muatKonteks();
  if (aktif?.onboardingSelesai && !sp.galat) redirect("/dasbor");
  const galat = sp.galat ? (GALAT[sp.galat] ?? GALAT.google) : null;
  const nama = pengguna.nama?.split(" ")[0];

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{nama ? `Halo, ${nama}!` : "Selamat datang!"}</h1>
        <p className="mt-1 text-muted-foreground">Tiga langkah singkat, lalu JudolGuard mulai menjaga kolom komentar Anda.</p>
      </div>

      {galat ? (
        <Alert variant="destructive">
          <AlertTriangle />
          <AlertTitle>Belum berhasil</AlertTitle>
          <AlertDescription>{galat}</AlertDescription>
        </Alert>
      ) : null}

      <section className="space-y-3">
        <h2 className="font-semibold">
          <span className="mr-2 text-muted-foreground">1.</span>Hubungkan channel YouTube
        </h2>
        {aktif ? (
          <Card>
            <CardContent className="flex items-center gap-3 pt-5">
              <AvatarChannel nama={aktif.judul} url={aktif.thumbnailUrl} className="size-11" />
              <div className="min-w-0">
                <div className="truncate font-medium">{aktif.judul}</div>
                <div className="truncate text-sm text-muted-foreground">{aktif.handle ?? "Terhubung"}</div>
              </div>
              <CheckCircle2 className="ml-auto size-5 text-success" />
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent className="space-y-4 pt-5">
              <p className="text-sm text-muted-foreground">
                Anda akan diarahkan ke Google. Pilih akun atau akun brand yang memiliki channel, lalu centang izin YouTube.
              </p>
              <ul className="grid gap-2 text-sm">
                <li className="flex gap-2">
                  <Eye className="mt-0.5 size-4 shrink-0 text-primary" />
                  Membaca komentar dan live chat di video Anda untuk diperiksa.
                </li>
                <li className="flex gap-2">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
                  Menyembunyikan, memulihkan, atau mem-ban sesuai pengaturan Anda.
                </li>
                <li className="flex gap-2">
                  <Lock className="mt-0.5 size-4 shrink-0 text-primary" />
                  Tidak pernah mengunggah, mengedit video, atau berkomentar atas nama Anda. Token disimpan terenkripsi.
                </li>
              </ul>
              <Button size="lg" asChild>
                <a href="/api/youtube/hubungkan">
                  <SquarePlay /> Hubungkan dengan Google
                </a>
              </Button>
            </CardContent>
          </Card>
        )}
      </section>

      {aktif && !aktif.onboardingSelesai ? (
        <OnboardingForm channelId={aktif.id} />
      ) : aktif?.onboardingSelesai ? (
        // Halaman ini hanya terbuka untuk channel yang sudah siap bila ada galat
        // (misalnya gagal menghubungkan ulang). Arahkan kembali ke dasbor.
        <Button variant="outline" asChild>
          <Link href="/dasbor">Kembali ke dasbor</Link>
        </Button>
      ) : (
        <div className="space-y-2 opacity-50" aria-hidden="true">
          <h2 className="font-semibold">
            <span className="mr-2 text-muted-foreground">2.</span>Pilih mode
          </h2>
          <h2 className="font-semibold">
            <span className="mr-2 text-muted-foreground">3.</span>Atur ketegasan
          </h2>
        </div>
      )}
    </div>
  );
}
