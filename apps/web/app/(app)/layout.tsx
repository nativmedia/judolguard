import { DemoBanner } from "@/components/demo-banner";
import { Logo } from "@/components/logo";
import { MenuPengguna } from "@/components/menu-pengguna";
import { NavAplikasi } from "@/components/nav-aplikasi";
import { PilihChannel } from "@/components/pilih-channel";
import { ThemeToggle } from "@/components/theme-toggle";
import { modeDemo } from "@/lib/env";
import { muatKonteks } from "@/lib/konteks";

export default async function LayoutAplikasi({ children }: { children: React.ReactNode }) {
  const { pengguna, data, channels, aktif } = await muatKonteks();
  const siap = !!aktif?.onboardingSelesai;
  const jumlahReview = siap ? (await data.antreanReview(aktif.id, { halaman: 1, perHalaman: 1 })).total : 0;

  return (
    <div className="flex min-h-dvh flex-col">
      {modeDemo() ? <DemoBanner /> : null}
      <header className="border-b bg-card/60 backdrop-blur supports-[backdrop-filter]:bg-card/50">
        <div className="mx-auto flex h-14 max-w-6xl min-w-0 items-center gap-3 px-4 sm:px-6">
          <Logo href={siap ? "/dasbor" : "/"} ringkas />
          {channels.length > 0 && aktif ? (
            <>
              <span className="hidden h-5 w-px bg-border sm:block" />
              <PilihChannel
                daftar={channels.map((c) => ({ id: c.id, judul: c.judul, thumbnailUrl: c.thumbnailUrl }))}
                aktifId={aktif.id}
              />
            </>
          ) : null}
          <div className="ml-auto flex items-center gap-1">
            <ThemeToggle />
            <MenuPengguna nama={pengguna.nama} email={pengguna.email} avatarUrl={pengguna.avatarUrl} />
          </div>
        </div>
        {siap ? (
          <div className="mx-auto max-w-6xl px-2 sm:px-4">
            <NavAplikasi jumlahReview={jumlahReview} />
          </div>
        ) : null}
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">{children}</main>
    </div>
  );
}
