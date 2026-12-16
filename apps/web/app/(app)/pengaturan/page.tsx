import type { Metadata } from "next";
import { AvatarChannel } from "@/components/avatar";
import { AturanKata } from "@/components/aturan-kata";
import { AturanPenulis } from "@/components/aturan-penulis";
import { FormPengaturan } from "@/components/form-pengaturan";
import { PutusChannel } from "@/components/putus-channel";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { butuhChannelSiap } from "@/lib/konteks";

export const metadata: Metadata = { title: "Pengaturan" };

const STATUS: Record<string, { label: string; varian: "success" | "destructive" | "warning" }> = {
  active: { label: "Terhubung", varian: "success" },
  revoked: { label: "Izin dicabut", varian: "destructive" },
  no_permission: { label: "Tanpa izin", varian: "destructive" },
  error: { label: "Bermasalah", varian: "warning" },
};

export default async function HalamanPengaturan() {
  const { data, aktif } = await butuhChannelSiap();
  const [setelan, kata, penulis] = await Promise.all([
    data.pengaturan(aktif.id),
    data.aturanKata(aktif.id),
    data.aturanPenulis(aktif.id),
  ]);
  const st = STATUS[aktif.status] ?? STATUS.error!;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Pengaturan</h1>
        <p className="mt-1 text-sm text-muted-foreground">Berlaku untuk channel {aktif.judul}. Perubahan berlaku untuk komentar berikutnya.</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="min-w-0 space-y-6">
          {setelan ? (
            <FormPengaturan
              key={setelan.updated_at}
              channelId={aktif.id}
              awal={{
                aktif: setelan.aktif,
                mode: setelan.mode,
                ambang_hapus: Number(setelan.ambang_hapus),
                ambang_review: Number(setelan.ambang_review),
                ambang_membahas: Number(setelan.ambang_membahas),
                review_spam_lain: setelan.review_spam_lain,
                pantau_komentar: setelan.pantau_komentar,
                pantau_live: setelan.pantau_live,
                auto_ban: setelan.auto_ban,
                auto_ban_setelah: setelan.auto_ban_setelah,
                pakai_aturan_bawaan: setelan.pakai_aturan_bawaan,
              }}
            />
          ) : (
            <Card>
              <CardContent className="py-10 text-center text-sm text-muted-foreground">Pengaturan channel belum tersedia.</CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Daftar kata</CardTitle>
              <CardDescription>Kata atau pola khusus channel Anda, mis. nama situs yang sering muncul.</CardDescription>
            </CardHeader>
            <CardContent>
              <AturanKata channelId={aktif.id} daftar={kata} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Daftar penulis</CardTitle>
              <CardDescription>Penulis yang selalu aman (moderator, teman) atau selalu diblokir.</CardDescription>
            </CardHeader>
            <CardContent>
              <AturanPenulis channelId={aktif.id} daftar={penulis} />
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Channel</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-3">
                <AvatarChannel nama={aktif.judul} url={aktif.thumbnailUrl} className="size-11" />
                <div className="min-w-0">
                  <div className="truncate font-medium">{aktif.judul}</div>
                  <div className="truncate text-sm text-muted-foreground">{aktif.handle ?? aktif.ytChannelId}</div>
                </div>
                <Badge variant={st.varian} className="ml-auto">
                  {st.label}
                </Badge>
              </div>
              {aktif.statusPesan ? <p className="text-sm text-muted-foreground">{aktif.statusPesan}</p> : null}
              <div className="flex flex-wrap gap-2">
                <a
                  href="/api/youtube/hubungkan"
                  className="inline-flex h-9 items-center rounded-md border px-4 text-sm font-medium shadow-xs hover:bg-accent"
                >
                  Hubungkan ulang
                </a>
                <PutusChannel channelId={aktif.id} judul={aktif.judul} />
              </div>
              <p className="text-xs text-muted-foreground">
                Anda juga bisa mencabut akses kapan saja dari{" "}
                <a
                  href="https://myaccount.google.com/permissions"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-4"
                >
                  pengaturan keamanan akun Google
                </a>
                .
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
