"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Ban, EyeOff, Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { ajukanAksi } from "@/app/actions";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/dialog";
import type { ItemKeputusan } from "@/lib/data/tipe";

export function useAjukan() {
  const router = useRouter();
  const [sedang, mulai] = useTransition();
  const jalankan = (ids: string[], aksi: string, selesai?: () => void) =>
    mulai(async () => {
      const r = await ajukanAksi(ids, aksi);
      if (r.ok) toast.success(r.pesan);
      else toast.error(r.pesan);
      selesai?.();
      router.refresh();
    });
  return { sedang, jalankan };
}

/** Dialog konfirmasi untuk aksi permanen (rejected + ban tidak bisa dipulihkan). */
export function KonfirmasiBan({
  jumlah,
  onLanjut,
  children,
}: {
  jumlah: number;
  onLanjut: () => void;
  children: React.ReactNode;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>{children}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Hapus permanen dan ban penulis?</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2">
              <p>
                {jumlah > 1 ? `${jumlah} komentar` : "Komentar ini"} akan ditolak di YouTube dan penulisnya tidak bisa berkomentar
                lagi di channel Anda.
              </p>
              <p className="font-medium text-foreground">
                Komentar yang ditolak tidak bisa dipulihkan. Ini aturan YouTube, bukan JudolGuard.
              </p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Batal</AlertDialogCancel>
          <AlertDialogAction onClick={onLanjut} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
            Ya, hapus dan ban
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Tombol di riwayat aksi: Pulihkan, Sembunyikan, Ban sesuai status komentar. */
export function TombolAksiFeed({ item }: { item: Pick<ItemKeputusan, "id" | "status" | "statusYt" | "pesan"> }) {
  const { sedang, jalankan } = useAjukan();
  if (item.status === "antre" || item.status === "menunggu_review") return null;

  const bisaPulihkan = item.statusYt === "heldForReview";
  const bisaSembunyikan = item.statusYt === null || item.statusYt === "published";
  const bisaBan = item.statusYt !== "rejected" && !!item.pesan.penulisChannelId;
  if (!bisaPulihkan && !bisaSembunyikan && !bisaBan) return null;

  return (
    <>
      {sedang ? <Loader2 className="size-4 animate-spin self-center text-muted-foreground" /> : null}
      {bisaPulihkan ? (
        <Button size="sm" variant="outline" disabled={sedang} onClick={() => jalankan([item.id], "pulihkan")}>
          <RotateCcw /> Pulihkan
        </Button>
      ) : null}
      {bisaSembunyikan ? (
        <Button size="sm" variant="outline" disabled={sedang} onClick={() => jalankan([item.id], "hapus")}>
          <EyeOff /> Hapus
        </Button>
      ) : null}
      {bisaBan ? (
        <KonfirmasiBan jumlah={1} onLanjut={() => jalankan([item.id], "ban")}>
          <Button size="sm" variant="ghost" disabled={sedang} className="text-destructive hover:bg-destructive/10 hover:text-destructive">
            <Ban /> Ban penulis
          </Button>
        </KonfirmasiBan>
      ) : null}
    </>
  );
}
