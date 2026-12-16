"use client";
import { Button } from "@/components/ui/button";

export default function Galat({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="text-2xl font-semibold">Terjadi kesalahan</h1>
      <p className="max-w-md text-muted-foreground">
        Halaman ini gagal dimuat. Coba lagi sebentar. Bila terus terjadi, periksa konfigurasi server (variabel lingkungan Supabase dan
        Google).
      </p>
      <Button onClick={reset}>Coba lagi</Button>
    </div>
  );
}
