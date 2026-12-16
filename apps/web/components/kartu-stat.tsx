import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowUpRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function KartuStat({
  judul,
  nilai,
  keterangan,
  ikon: Ikon,
  href,
  sorot = false,
}: {
  judul: string;
  nilai: string;
  keterangan?: string;
  ikon: LucideIcon;
  href?: string;
  sorot?: boolean;
}) {
  const isi = (
    <Card className={cn("h-full p-5 transition-colors", href && "hover:border-primary/40 hover:bg-accent/30", sorot && "border-primary/40 bg-primary/5")}>
      <div className="flex items-start justify-between gap-2">
        <span className="text-sm text-muted-foreground">{judul}</span>
        <span className="flex size-8 items-center justify-center rounded-lg bg-secondary text-secondary-foreground">
          <Ikon className="size-4" />
        </span>
      </div>
      <div className="mt-2 flex items-end gap-2">
        <span className="text-3xl font-semibold tracking-tight tabular-nums">{nilai}</span>
        {href ? <ArrowUpRight className="mb-1.5 size-4 text-muted-foreground" /> : null}
      </div>
      {keterangan ? <p className="mt-1 text-xs text-muted-foreground">{keterangan}</p> : null}
    </Card>
  );
  return href ? (
    <Link href={href} className="block rounded-xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
      {isi}
    </Link>
  ) : (
    isi
  );
}
