"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import type { BarisPengaturan } from "@judolguard/db";
import { simpanPengaturan } from "@/app/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioCard, RadioGroup } from "@/components/ui/radio-group";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";

type Nilai = Omit<BarisPengaturan, "channel_id" | "updated_at">;

export const PILIHAN_MODE = [
  {
    nilai: "dry_run",
    judul: "Uji coba (dry run)",
    deskripsi: "Hanya mencatat komentar yang akan disembunyikan. Tidak ada yang diubah di YouTube. Cocok untuk minggu pertama.",
    lencana: "Disarankan untuk mulai",
  },
  {
    nilai: "review",
    judul: "Review dulu",
    deskripsi: "Semua komentar yang terdeteksi masuk antrean review. Anda yang memutuskan.",
  },
  {
    nilai: "auto",
    judul: "Hapus otomatis",
    deskripsi: "Komentar yang pasti promosi judol langsung disembunyikan. Yang meragukan tetap masuk antrean review.",
  },
] as const;

function BarisSakelar({
  id,
  judul,
  deskripsi,
  checked,
  onChange,
  lencana,
}: {
  id: string;
  judul: string;
  deskripsi: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  lencana?: string;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div className="grid gap-1">
        <Label htmlFor={id}>
          {judul}
          {lencana ? <Badge variant="secondary">{lencana}</Badge> : null}
        </Label>
        <p className="text-sm text-muted-foreground">{deskripsi}</p>
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

function SliderAmbang({
  id,
  judul,
  deskripsi,
  nilai,
  min,
  max,
  onChange,
}: {
  id: string;
  judul: string;
  deskripsi: string;
  nilai: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="grid gap-3 py-3">
      <div className="flex items-center justify-between gap-4">
        <Label htmlFor={id}>{judul}</Label>
        <span className="rounded-md bg-secondary px-2 py-0.5 text-sm font-semibold tabular-nums">{Math.round(nilai * 100)}%</span>
      </div>
      <Slider id={id} value={[nilai]} min={min} max={max} step={0.01} onValueChange={(v) => onChange(v[0] ?? nilai)} />
      <p className="text-sm text-muted-foreground">{deskripsi}</p>
    </div>
  );
}

export function FormPengaturan({ channelId, awal }: { channelId: string; awal: Nilai }) {
  const router = useRouter();
  const [nilai, setNilai] = useState<Nilai>(awal);
  const [sedang, mulai] = useTransition();
  const ubah = <K extends keyof Nilai>(k: K, v: Nilai[K]) => setNilai((n) => ({ ...n, [k]: v }));
  const berubah = JSON.stringify(nilai) !== JSON.stringify(awal);

  const simpan = () =>
    mulai(async () => {
      const r = await simpanPengaturan(channelId, nilai);
      if (r.ok) toast.success(r.pesan);
      else toast.error(r.pesan);
      router.refresh();
    });

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Perlindungan</CardTitle>
          <CardDescription>Cara JudolGuard menangani komentar yang terdeteksi.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <BarisSakelar
            id="aktif"
            judul="Perlindungan aktif"
            deskripsi="Matikan untuk menghentikan pemeriksaan sementara. Data dan pengaturan tetap tersimpan."
            checked={nilai.aktif}
            onChange={(v) => ubah("aktif", v)}
          />
          <RadioGroup value={nilai.mode} onValueChange={(v) => ubah("mode", v as Nilai["mode"])} aria-label="Mode">
            {PILIHAN_MODE.map((m) => (
              <RadioCard
                key={m.nilai}
                value={m.nilai}
                judul={m.judul}
                deskripsi={m.deskripsi}
                lencana={"lencana" in m ? <Badge variant="secondary">{m.lencana}</Badge> : undefined}
              />
            ))}
          </RadioGroup>
          <p className="text-xs text-muted-foreground">
            &ldquo;Disembunyikan&rdquo; berarti status komentar di YouTube diubah menjadi <em>ditahan untuk ditinjau</em>: hilang dari
            publik dan bisa dipulihkan.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Ambang deteksi</CardTitle>
          <CardDescription>
            Jev memberi skor 0–100% seberapa yakin sebuah komentar mempromosikan judol. Ambang lebih tinggi berarti lebih hati-hati.
          </CardDescription>
        </CardHeader>
        <CardContent className="divide-y">
          <SliderAmbang
            id="ambang_hapus"
            judul="Sembunyikan otomatis bila skor promosi ≥"
            deskripsi="Disarankan 90% atau lebih agar komentar normal tidak ikut tersembunyi."
            nilai={nilai.ambang_hapus}
            min={0.5}
            max={0.99}
            onChange={(v) => setNilai((n) => ({ ...n, ambang_hapus: v, ambang_review: Math.min(n.ambang_review, v) }))}
          />
          <SliderAmbang
            id="ambang_review"
            judul="Masukkan ke antrean review bila skor promosi ≥"
            deskripsi="Komentar di antara ambang review dan ambang sembunyi menunggu keputusan Anda."
            nilai={nilai.ambang_review}
            min={0.3}
            max={nilai.ambang_hapus}
            onChange={(v) => ubah("ambang_review", v)}
          />
          <SliderAmbang
            id="ambang_membahas"
            judul="Lindungi komentar yang membahas judol bila skor ≥"
            deskripsi="Komentar yang mengkritik atau bercerita tentang judol tidak disembunyikan otomatis, tetapi masuk review."
            nilai={nilai.ambang_membahas}
            min={0.1}
            max={0.9}
            onChange={(v) => ubah("ambang_membahas", v)}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Pemantauan</CardTitle>
        </CardHeader>
        <CardContent className="divide-y">
          <BarisSakelar
            id="pantau_komentar"
            judul="Komentar video"
            deskripsi="Periksa komentar dan balasan baru di semua video."
            checked={nilai.pantau_komentar}
            onChange={(v) => ubah("pantau_komentar", v)}
          />
          <BarisSakelar
            id="pantau_live"
            judul="Live chat"
            deskripsi="Periksa pesan live chat selama siaran berlangsung."
            lencana="Segera hadir"
            checked={nilai.pantau_live}
            onChange={(v) => ubah("pantau_live", v)}
          />
          <BarisSakelar
            id="review_spam_lain"
            judul="Review spam lain"
            deskripsi="Masukkan spam yang bukan judol (pinjol, investasi bodong, bot) ke antrean review. Tidak pernah disembunyikan otomatis."
            checked={nilai.review_spam_lain}
            onChange={(v) => ubah("review_spam_lain", v)}
          />
          <BarisSakelar
            id="pakai_aturan_bawaan"
            judul="Aturan bawaan JudolGuard"
            deskripsi="Pola nama situs judol yang umum (mis. huruf+angka seperti 'gacor88'). Hanya menandai, keputusan tetap dari Jev."
            checked={nilai.pakai_aturan_bawaan}
            onChange={(v) => ubah("pakai_aturan_bawaan", v)}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Ban otomatis</CardTitle>
          <CardDescription>
            Ban memakai status &ldquo;ditolak&rdquo; di YouTube. Komentar yang ditolak tidak bisa dipulihkan, dan penulisnya tidak bisa
            berkomentar lagi di channel Anda.
          </CardDescription>
        </CardHeader>
        <CardContent className="divide-y">
          <BarisSakelar
            id="auto_ban"
            judul="Ban penulis yang berulang kali mengirim promosi judol"
            deskripsi="Hanya berlaku di mode hapus otomatis."
            checked={nilai.auto_ban}
            onChange={(v) => ubah("auto_ban", v)}
          />
          <div className="flex items-center justify-between gap-4 py-3">
            <Label htmlFor="auto_ban_setelah">Ban setelah pelanggaran ke-</Label>
            <Input
              id="auto_ban_setelah"
              type="number"
              min={1}
              max={50}
              className="w-24 text-right tabular-nums"
              disabled={!nilai.auto_ban}
              value={nilai.auto_ban_setelah}
              onChange={(e) => ubah("auto_ban_setelah", Math.min(50, Math.max(1, Number(e.target.value) || 1)))}
            />
          </div>
        </CardContent>
      </Card>

      <div className="sticky bottom-4 z-10 flex justify-end">
        <div className="flex items-center gap-3 rounded-xl border bg-card/95 p-2 pl-4 shadow-lg backdrop-blur">
          <span className="text-sm text-muted-foreground">{berubah ? "Ada perubahan yang belum disimpan" : "Semua tersimpan"}</span>
          <Button onClick={simpan} disabled={!berubah || sedang}>
            {sedang ? <Loader2 className="animate-spin" /> : <Save />} Simpan
          </Button>
        </div>
      </div>
    </div>
  );
}
