"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Unplug } from "lucide-react";
import { toast } from "sonner";
import { putuskanChannel } from "@/app/actions";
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

export function PutusChannel({ channelId, judul }: { channelId: string; judul: string }) {
  const router = useRouter();
  const [sedang, mulai] = useTransition();
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="outline" className="border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive">
          <Unplug /> Putuskan channel
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Putuskan {judul}?</AlertDialogTitle>
          <AlertDialogDescription>
            Izin YouTube dicabut dan semua data channel ini di JudolGuard (riwayat, pengaturan, daftar kata) dihapus. Komentar yang
            sudah disembunyikan tetap tersembunyi di YouTube dan bisa Anda pulihkan dari YouTube Studio.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Batal</AlertDialogCancel>
          <AlertDialogAction
            disabled={sedang}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            onClick={() =>
              mulai(async () => {
                const r = await putuskanChannel(channelId);
                if (r.ok) {
                  toast.success(r.pesan);
                  router.push("/onboarding");
                } else toast.error(r.pesan);
                router.refresh();
              })
            }
          >
            Ya, putuskan
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
