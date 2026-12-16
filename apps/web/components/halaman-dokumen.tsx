import Link from "next/link";
import { KakiSitus } from "@/components/kaki-situs";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";

/** Kerangka halaman teks panjang (privasi, ketentuan). */
export function HalamanDokumen({ judul, diperbarui, children }: { judul: string; diperbarui: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b">
        <div className="mx-auto flex h-14 max-w-6xl items-center px-4 sm:px-6">
          <Logo />
          <div className="ml-auto flex items-center gap-3 text-sm">
            <ThemeToggle />
            <Link href="/masuk" className="font-medium text-primary">
              Masuk
            </Link>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-12 sm:px-6">
        <h1 className="text-3xl font-semibold tracking-tight">{judul}</h1>
        <p className="mt-2 text-sm text-muted-foreground">Terakhir diperbarui: {diperbarui}</p>
        <div className="mt-8 space-y-6 text-[15px] leading-relaxed [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-4 [&_h2]:mt-10 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:tracking-tight [&_li]:mt-1.5 [&_ul]:list-disc [&_ul]:pl-6">
          {children}
        </div>
      </main>
      <KakiSitus />
    </div>
  );
}
