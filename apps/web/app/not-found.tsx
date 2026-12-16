import Link from "next/link";
import { Button } from "@/components/ui/button";
import { LogoIkon } from "@/components/logo";

export default function TidakDitemukan() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-4 text-center">
      <LogoIkon className="size-12" />
      <h1 className="text-2xl font-semibold">Halaman tidak ditemukan</h1>
      <p className="text-muted-foreground">Alamat yang Anda buka tidak ada atau sudah dipindahkan.</p>
      <Button asChild>
        <Link href="/">Kembali ke beranda</Link>
      </Button>
    </div>
  );
}
