"use client";
import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Inbox, LayoutDashboard, ListChecks, ScanSearch, Settings } from "lucide-react";
import { cn } from "@/lib/utils";

const MENU = [
  { href: "/dasbor", label: "Dasbor", ikon: LayoutDashboard },
  { href: "/aksi", label: "Riwayat aksi", ikon: ListChecks },
  { href: "/review", label: "Review", ikon: Inbox },
  { href: "/cek-video", label: "Cek video", ikon: ScanSearch },
  { href: "/pengaturan", label: "Pengaturan", ikon: Settings },
];

export function NavAplikasi({ jumlahReview }: { jumlahReview: number }) {
  const jalur = usePathname();
  const nav = useRef<HTMLElement>(null);
  // Di layar sempit menu bisa digulir ke samping: pastikan menu yang aktif terlihat.
  useEffect(() => {
    nav.current?.querySelector<HTMLElement>('[aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [jalur]);
  return (
    <nav ref={nav} className="-mb-px flex gap-1 overflow-x-auto" aria-label="Menu utama">
      {MENU.map(({ href, label, ikon: Ikon }) => {
        const aktif = jalur === href || jalur.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={aktif ? "page" : undefined}
            className={cn(
              "flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors",
              aktif
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:border-border hover:text-foreground",
            )}
          >
            <Ikon className="size-4" />
            {label}
            {href === "/review" && jumlahReview > 0 ? (
              <span className="rounded-full bg-primary px-1.5 py-px text-[11px] leading-4 font-semibold text-primary-foreground tabular-nums">
                {jumlahReview > 99 ? "99+" : jumlahReview}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
