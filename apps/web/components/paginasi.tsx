import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { angka } from "@/lib/format";

export function Paginasi({
  halaman,
  perHalaman,
  total,
  href,
}: {
  halaman: number;
  perHalaman: number;
  total: number;
  href: (halaman: number) => string;
}) {
  const jumlahHalaman = Math.max(1, Math.ceil(total / perHalaman));
  if (jumlahHalaman <= 1) return null;
  const dari = (halaman - 1) * perHalaman + 1;
  const sampai = Math.min(total, halaman * perHalaman);
  return (
    <div className="flex items-center justify-between gap-2 border-t px-4 py-3 text-sm text-muted-foreground sm:px-5">
      <span className="tabular-nums">
        {angka(dari)}–{angka(sampai)} dari {angka(total)}
      </span>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" asChild={halaman > 1} disabled={halaman <= 1}>
          {halaman > 1 ? (
            <Link href={href(halaman - 1)}>
              <ChevronLeft /> Sebelumnya
            </Link>
          ) : (
            <span>
              <ChevronLeft /> Sebelumnya
            </span>
          )}
        </Button>
        <Button variant="outline" size="sm" asChild={halaman < jumlahHalaman} disabled={halaman >= jumlahHalaman}>
          {halaman < jumlahHalaman ? (
            <Link href={href(halaman + 1)}>
              Berikutnya <ChevronRight />
            </Link>
          ) : (
            <span>
              Berikutnya <ChevronRight />
            </span>
          )}
        </Button>
      </div>
    </div>
  );
}
