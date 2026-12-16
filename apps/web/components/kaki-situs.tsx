import Link from "next/link";
import { Logo } from "@/components/logo";

export function KakiSitus() {
  return (
    <footer className="border-t">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <Logo />
        <nav className="flex flex-wrap gap-x-5 gap-y-2">
          <Link href="/privasi" className="hover:text-foreground">
            Kebijakan Privasi
          </Link>
          <Link href="/ketentuan" className="hover:text-foreground">
            Ketentuan Layanan
          </Link>
          <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer" className="hover:text-foreground">
            Persyaratan YouTube
          </a>
        </nav>
      </div>
      <p className="mx-auto max-w-6xl px-4 pb-8 text-xs text-muted-foreground sm:px-6">
        JudolGuard memakai YouTube API Services. JudolGuard tidak berafiliasi dengan YouTube atau Google.
      </p>
    </footer>
  );
}
