import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { masukGoogle } from "@/app/actions";
import { LogoIkon } from "@/components/logo";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { penggunaSaatIni } from "@/lib/auth";
import { modeDemo } from "@/lib/env";
import { jalurAman } from "@/lib/validasi";

export const metadata: Metadata = { title: "Masuk" };

function IkonGoogle() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5">
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.7Z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9h-4v3.1A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.4 14.4a7.2 7.2 0 0 1 0-4.7V6.6h-4a12 12 0 0 0 0 10.9l4-3.1Z" />
      <path fill="#EA4335" d="M12 4.8c1.7 0 3.3.6 4.5 1.8l3.4-3.4A12 12 0 0 0 1.4 6.6l4 3.1C6.3 6.9 8.9 4.8 12 4.8Z" />
    </svg>
  );
}

export default async function HalamanMasuk({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const lanjut = jalurAman(sp.lanjut);
  if (await penggunaSaatIni().catch(() => null)) {
    if (!modeDemo()) redirect(lanjut);
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[radial-gradient(ellipse_at_top,var(--color-accent),transparent_60%)] px-4 py-12">
      <Card className="w-full max-w-sm">
        <CardContent className="space-y-6 pt-8 pb-8 text-center">
          <Link href="/" className="mx-auto inline-flex">
            <LogoIkon className="size-12" />
          </Link>
          <div className="space-y-1.5">
            <h1 className="text-xl font-semibold tracking-tight">Masuk ke JudolGuard</h1>
            <p className="text-sm text-muted-foreground">Pakai akun Google Anda. Channel YouTube dihubungkan di langkah berikutnya.</p>
          </div>

          {sp.galat ? (
            <Alert variant="destructive" className="text-left">
              <AlertTriangle />
              <AlertDescription>Login gagal atau dibatalkan. Silakan coba lagi.</AlertDescription>
            </Alert>
          ) : null}

          <form action={masukGoogle}>
            <input type="hidden" name="lanjut" value={lanjut} />
            <Button type="submit" variant="outline" size="lg" className="w-full">
              <IkonGoogle /> Masuk dengan Google
            </Button>
          </form>
          {modeDemo() ? <p className="text-xs text-muted-foreground">Mode demo: tombol ini langsung membuka dasbor contoh.</p> : null}

          <p className="text-xs leading-relaxed text-muted-foreground">
            Dengan masuk, Anda menyetujui{" "}
            <Link href="/ketentuan" className="underline underline-offset-4">
              Ketentuan Layanan
            </Link>{" "}
            dan{" "}
            <Link href="/privasi" className="underline underline-offset-4">
              Kebijakan Privasi
            </Link>{" "}
            JudolGuard, serta{" "}
            <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
              Persyaratan Layanan YouTube
            </a>
            .
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
