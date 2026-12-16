"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { pilihChannel } from "@/app/actions";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AvatarChannel } from "@/components/avatar";

interface Opsi {
  id: string;
  judul: string;
  thumbnailUrl: string | null;
}

export function PilihChannel({ daftar, aktifId }: { daftar: Opsi[]; aktifId: string }) {
  const router = useRouter();
  const [sedang, mulai] = useTransition();
  return (
    <Select
      value={aktifId}
      disabled={sedang}
      onValueChange={(v) => {
        if (v === "__tambah") {
          window.location.href = "/api/youtube/hubungkan";
          return;
        }
        mulai(async () => {
          const r = await pilihChannel(v);
          if (!r.ok) toast.error(r.pesan);
          router.refresh();
        });
      }}
    >
      <SelectTrigger className="h-9 w-auto max-w-[11rem] min-w-0 gap-2 sm:max-w-[15rem] border-transparent bg-secondary/60 shadow-none" aria-label="Pilih channel">
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="start" className="min-w-[14rem]">
        {daftar.map((c) => (
          <SelectItem key={c.id} value={c.id}>
            <span className="flex items-center gap-2">
              <AvatarChannel nama={c.judul} url={c.thumbnailUrl} className="size-5 text-[9px]" />
              <span className="truncate">{c.judul}</span>
            </span>
          </SelectItem>
        ))}
        <SelectItem value="__tambah">
          <span className="flex items-center gap-2 text-muted-foreground">
            <Plus className="size-4" /> Hubungkan channel lain
          </span>
        </SelectItem>
      </SelectContent>
    </Select>
  );
}
