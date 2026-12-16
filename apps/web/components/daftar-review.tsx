"use client";
import { useMemo, useState } from "react";
import { Ban, Check, EyeOff, Loader2 } from "lucide-react";
import type { ItemKeputusan } from "@/lib/data/tipe";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ItemKomentar } from "@/components/item-komentar";
import { KonfirmasiBan, useAjukan } from "@/components/tombol-aksi";

export function DaftarReview({ item, labelAlasan }: { item: ItemKeputusan[]; labelAlasan: Record<string, string[]> }) {
  const [dipilih, setDipilih] = useState<Set<string>>(new Set());
  const { sedang, jalankan } = useAjukan();
  const ids = useMemo(() => item.map((i) => i.id), [item]);
  const semua = dipilih.size > 0 && dipilih.size === ids.length;
  const sebagian = dipilih.size > 0 && !semua;
  const pilihan = [...dipilih];
  const kosongkan = () => setDipilih(new Set());

  const ubah = (id: string, v: boolean) =>
    setDipilih((s) => {
      const n = new Set(s);
      if (v) n.add(id);
      else n.delete(id);
      return n;
    });

  return (
    <div>
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b bg-card/95 px-4 py-3 backdrop-blur sm:px-5">
        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={semua ? true : sebagian ? "indeterminate" : false}
            onCheckedChange={(v) => setDipilih(v === true ? new Set(ids) : new Set())}
            aria-label="Pilih semua"
          />
          {dipilih.size > 0 ? `${dipilih.size} dipilih` : "Pilih semua"}
        </label>
        <div className="ml-auto flex flex-wrap gap-2">
          {sedang ? <Loader2 className="size-4 animate-spin self-center text-muted-foreground" /> : null}
          <Button size="sm" variant="outline" disabled={sedang || dipilih.size === 0} onClick={() => jalankan(pilihan, "setujui", kosongkan)}>
            <Check /> Setujui
          </Button>
          <Button size="sm" disabled={sedang || dipilih.size === 0} onClick={() => jalankan(pilihan, "hapus", kosongkan)}>
            <EyeOff /> Hapus
          </Button>
          <KonfirmasiBan jumlah={dipilih.size} onLanjut={() => jalankan(pilihan, "hapus_ban", kosongkan)}>
            <Button size="sm" variant="destructive" disabled={sedang || dipilih.size === 0}>
              <Ban /> Hapus + Ban
            </Button>
          </KonfirmasiBan>
        </div>
      </div>
      <ul className="divide-y">
        {item.map((it) => (
          <ItemKomentar
            key={it.id}
            item={it}
            labelAlasan={labelAlasan[it.id] ?? []}
            pilih={
              <Checkbox
                checked={dipilih.has(it.id)}
                onCheckedChange={(v) => ubah(it.id, v === true)}
                aria-label={`Pilih komentar dari ${it.pesan.penulisNama}`}
              />
            }
            aksi={
              <>
                <Button size="sm" variant="outline" disabled={sedang} onClick={() => jalankan([it.id], "setujui")}>
                  <Check /> Setujui
                </Button>
                <Button size="sm" variant="outline" disabled={sedang} onClick={() => jalankan([it.id], "hapus")}>
                  <EyeOff /> Hapus
                </Button>
                {it.pesan.penulisChannelId ? (
                  <KonfirmasiBan jumlah={1} onLanjut={() => jalankan([it.id], "hapus_ban")}>
                    <Button size="sm" variant="ghost" disabled={sedang} className="text-destructive hover:bg-destructive/10 hover:text-destructive">
                      <Ban /> Hapus + Ban
                    </Button>
                  </KonfirmasiBan>
                ) : null}
              </>
            }
          />
        ))}
      </ul>
    </div>
  );
}
