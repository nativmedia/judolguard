"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { mintaPeriksaVideo } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function FormCekVideo({ channelId }: { channelId: string }) {
  const router = useRouter();
  const [sedang, mulai] = useTransition();
  const [tautan, setTautan] = useState("");
  const [galat, setGalat] = useState<string | null>(null);

  const kirim = (e: React.FormEvent) => {
    e.preventDefault();
    setGalat(null);
    mulai(async () => {
      const r = await mintaPeriksaVideo(channelId, tautan);
      if (r.ok) {
        toast.success(r.pesan);
        setTautan("");
      } else {
        setGalat(r.pesan);
        toast.error(r.pesan);
      }
      router.refresh();
    });
  };

  return (
    <form onSubmit={kirim} className="space-y-2">
      <label htmlFor="tautan-video" className="text-sm font-medium">
        Tautan video YouTube
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          id="tautan-video"
          value={tautan}
          onChange={(e) => setTautan(e.target.value)}
          placeholder="https://youtu.be/…"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={galat ? true : undefined}
          aria-describedby={galat ? "tautan-video-galat" : "tautan-video-ket"}
          className="h-10"
        />
        <Button type="submit" disabled={sedang || !tautan.trim()} className="h-10 sm:w-32">
          {sedang ? <Loader2 className="animate-spin" /> : <Search />}
          Periksa
        </Button>
      </div>
      {galat ? (
        <p id="tautan-video-galat" className="text-sm text-destructive">
          {galat}
        </p>
      ) : (
        <p id="tautan-video-ket" className="text-xs text-muted-foreground">
          Bisa tautan video biasa, Shorts, atau siaran live. Maksimal 20 pemeriksaan per hari.
        </p>
      )}
    </form>
  );
}
