"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { BarisAturanKata } from "@judolguard/db";
import { hapusAturanKata, tambahAturanKata } from "@/app/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const JENIS = {
  blocklist: { label: "Blokir", ket: "Langsung disembunyikan tanpa bertanya ke Jev", varian: "destructive" },
  allowlist: { label: "Aman", ket: "Tidak pernah disembunyikan", varian: "success" },
  prafilter: { label: "Tandai", ket: "Ditandai, keputusan tetap dari Jev", varian: "secondary" },
} as const;
const COCOK = { mengandung: "Mengandung", persis: "Kata persis", regex: "Regex" } as const;
const TARGET = { teks: "Isi komentar", penulis: "Nama penulis" } as const;

export function AturanKata({ channelId, daftar }: { channelId: string; daftar: BarisAturanKata[] }) {
  const router = useRouter();
  const [sedang, mulai] = useTransition();
  const [jenis, setJenis] = useState<keyof typeof JENIS>("blocklist");
  const [cocok, setCocok] = useState<keyof typeof COCOK>("mengandung");
  const [target, setTarget] = useState<keyof typeof TARGET>("teks");
  const [pola, setPola] = useState("");

  const tambah = (e: React.FormEvent) => {
    e.preventDefault();
    mulai(async () => {
      const r = await tambahAturanKata(channelId, { jenis, cocok, target, pola });
      if (r.ok) {
        toast.success(r.pesan);
        setPola("");
      } else toast.error(r.pesan);
      router.refresh();
    });
  };
  const hapus = (id: string) =>
    mulai(async () => {
      const r = await hapusAturanKata(id);
      if (r.ok) toast.success(r.pesan);
      else toast.error(r.pesan);
      router.refresh();
    });

  return (
    <div className="space-y-4">
      <form onSubmit={tambah} className="grid gap-2 sm:grid-cols-[8rem_9rem_9rem_1fr_auto]">
        <Select value={jenis} onValueChange={(v) => setJenis(v as keyof typeof JENIS)}>
          <SelectTrigger aria-label="Jenis aturan">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(JENIS).map(([k, v]) => (
              <SelectItem key={k} value={k}>
                {v.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={cocok} onValueChange={(v) => setCocok(v as keyof typeof COCOK)}>
          <SelectTrigger aria-label="Cara mencocokkan">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(COCOK).map(([k, v]) => (
              <SelectItem key={k} value={k}>
                {v}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={target} onValueChange={(v) => setTarget(v as keyof typeof TARGET)}>
          <SelectTrigger aria-label="Diterapkan pada">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(TARGET).map(([k, v]) => (
              <SelectItem key={k} value={k}>
                {v}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          value={pola}
          onChange={(e) => setPola(e.target.value)}
          placeholder={cocok === "regex" ? "mis. gacor\\d+" : "mis. dewa88"}
          maxLength={200}
          aria-label="Kata atau pola"
        />
        <Button type="submit" disabled={sedang || pola.trim().length === 0}>
          {sedang ? <Loader2 className="animate-spin" /> : <Plus />} Tambah
        </Button>
      </form>
      <p className="text-xs text-muted-foreground">
        {JENIS[jenis].label}: {JENIS[jenis].ket}. Pencocokan dilakukan setelah teks dinormalisasi, jadi &ldquo;D E W A 8 8&rdquo; dan
        &ldquo;𝐃𝐄𝐖𝐀𝟖𝟖&rdquo; tetap cocok dengan &ldquo;dewa88&rdquo;.
      </p>

      {daftar.length === 0 ? (
        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">Belum ada aturan kata.</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {daftar.map((a) => (
            <li key={a.id} className="flex items-center gap-3 px-3 py-2.5">
              <Badge variant={JENIS[a.jenis].varian}>{JENIS[a.jenis].label}</Badge>
              <code className="min-w-0 flex-1 truncate rounded bg-muted px-1.5 py-0.5 text-sm">{a.pola}</code>
              <span className="hidden text-xs text-muted-foreground sm:inline">
                {COCOK[a.cocok]} · {TARGET[a.target]}
              </span>
              <Button variant="ghost" size="icon" disabled={sedang} onClick={() => hapus(a.id)} aria-label={`Hapus aturan ${a.pola}`}>
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
