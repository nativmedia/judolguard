"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { BarisAturanPenulis } from "@judolguard/db";
import { hapusAturanPenulis, tambahAturanPenulis } from "@/app/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function AturanPenulis({ channelId, daftar }: { channelId: string; daftar: BarisAturanPenulis[] }) {
  const router = useRouter();
  const [sedang, mulai] = useTransition();
  const [jenis, setJenis] = useState<"allow" | "block">("allow");
  const [nilai, setNilai] = useState("");

  const tambah = (e: React.FormEvent) => {
    e.preventDefault();
    mulai(async () => {
      const r = await tambahAturanPenulis(channelId, { jenis, nilai });
      if (r.ok) {
        toast.success(r.pesan);
        setNilai("");
      } else toast.error(r.pesan);
      router.refresh();
    });
  };
  const hapus = (id: string) =>
    mulai(async () => {
      const r = await hapusAturanPenulis(id);
      if (r.ok) toast.success(r.pesan);
      else toast.error(r.pesan);
      router.refresh();
    });

  return (
    <div className="space-y-4">
      <form onSubmit={tambah} className="grid gap-2 sm:grid-cols-[10rem_1fr_auto]">
        <Select value={jenis} onValueChange={(v) => setJenis(v as "allow" | "block")}>
          <SelectTrigger aria-label="Jenis">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="allow">Selalu aman</SelectItem>
            <SelectItem value="block">Selalu blokir</SelectItem>
          </SelectContent>
        </Select>
        <Input
          value={nilai}
          onChange={(e) => setNilai(e.target.value)}
          placeholder="ID channel (UC...), URL channel, atau nama tampilan"
          maxLength={200}
          aria-label="Penulis"
        />
        <Button type="submit" disabled={sedang || nilai.trim().length === 0}>
          {sedang ? <Loader2 className="animate-spin" /> : <Plus />} Tambah
        </Button>
      </form>
      <p className="text-xs text-muted-foreground">
        ID channel lebih tepat daripada nama, karena nama tampilan bisa ditiru. Penulis yang aman (mis. moderator) tidak pernah
        disembunyikan.
      </p>
      {daftar.length === 0 ? (
        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">Belum ada penulis di daftar.</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {daftar.map((a) => (
            <li key={a.id} className="flex items-center gap-3 px-3 py-2.5">
              <Badge variant={a.jenis === "allow" ? "success" : "destructive"}>{a.jenis === "allow" ? "Aman" : "Blokir"}</Badge>
              <span className="min-w-0 flex-1 truncate text-sm">
                {a.nama ?? a.yt_author_channel_id}
                {a.nama && a.yt_author_channel_id ? (
                  <span className="ml-2 text-xs text-muted-foreground">{a.yt_author_channel_id}</span>
                ) : null}
              </span>
              <Button variant="ghost" size="icon" disabled={sedang} onClick={() => hapus(a.id)} aria-label="Hapus dari daftar">
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
