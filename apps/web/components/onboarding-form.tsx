"use client";
import { useState, useTransition } from "react";
import { ArrowRight, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { selesaiOnboarding } from "@/app/actions";
import { PILIHAN_MODE } from "@/components/form-pengaturan";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RadioCard, RadioGroup } from "@/components/ui/radio-group";

const PRESET = [
  { id: "hati", judul: "Sangat hati-hati", hapus: 0.95, review: 0.7, ket: "Paling sedikit salah sembunyi. Beberapa spam bisa lolos ke review." },
  { id: "seimbang", judul: "Seimbang", hapus: 0.9, review: 0.6, ket: "Pilihan bawaan. Cocok untuk sebagian besar channel." },
  { id: "tegas", judul: "Tegas", hapus: 0.85, review: 0.5, ket: "Lebih banyak spam tertangkap. Periksa riwayat lebih sering." },
] as const;

export function OnboardingForm({ channelId }: { channelId: string }) {
  const [mode, setMode] = useState<"auto" | "review" | "dry_run">("dry_run");
  const [preset, setPreset] = useState<(typeof PRESET)[number]["id"]>("seimbang");
  const [sedang, mulai] = useTransition();

  const selesai = () =>
    mulai(async () => {
      const p = PRESET.find((x) => x.id === preset)!;
      const r = await selesaiOnboarding(channelId, { mode, ambang_hapus: p.hapus, ambang_review: p.review });
      if (r && !r.ok) toast.error(r.pesan);
    });

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h2 className="font-semibold">
          <span className="mr-2 text-muted-foreground">2.</span>Mulai dengan mode apa?
        </h2>
        <RadioGroup value={mode} onValueChange={(v) => setMode(v as typeof mode)}>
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
      </section>

      <section className="space-y-3">
        <h2 className="font-semibold">
          <span className="mr-2 text-muted-foreground">3.</span>Seberapa ketat?
        </h2>
        <RadioGroup value={preset} onValueChange={(v) => setPreset(v as typeof preset)} className="sm:grid-cols-3">
          {PRESET.map((p) => (
            <RadioCard
              key={p.id}
              value={p.id}
              judul={p.judul}
              deskripsi={
                <>
                  {p.ket}
                  <span className="mt-1 block text-xs tabular-nums">
                    Sembunyikan ≥ {Math.round(p.hapus * 100)}%, review ≥ {Math.round(p.review * 100)}%
                  </span>
                </>
              }
            />
          ))}
        </RadioGroup>
        <p className="text-sm text-muted-foreground">Semua bisa diubah nanti di Pengaturan, termasuk daftar kata dan penulis.</p>
      </section>

      <Button size="lg" onClick={selesai} disabled={sedang}>
        {sedang ? <Loader2 className="animate-spin" /> : null}
        Selesai, buka dasbor <ArrowRight />
      </Button>
    </div>
  );
}
