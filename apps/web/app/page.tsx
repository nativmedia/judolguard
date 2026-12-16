import Link from "next/link";
import { ArrowRight, Check, EyeOff, FlaskConical, Inbox, Radio, RotateCcw, ScanSearch, ShieldCheck, Sparkles } from "lucide-react";
import { KakiSitus } from "@/components/kaki-situs";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

const CONTOH = [
  { nama: "Rezeki Lancar", teks: "𝐒𝐋𝐎𝐓 𝐆𝐀𝐂𝐎𝐑 hari ini maxwin terus di D E W A 8 8 🔥", skor: 99, spam: true },
  { nama: "Dewi Lestari", teks: "Resepnya enak banget bu, udah aku coba kemarin 😍", skor: 1, spam: false },
  { nama: "Mas Bejo", teks: "yg cari situs aman main di P U L A U 7 7 7 wd cepet bgt", skor: 97, spam: true },
  { nama: "Rina Kartika", teks: "Judol emang ngerusak, sepupuku habis 20 juta gara2 slot", skor: 18, spam: false },
];

const FITUR = [
  { ikon: ScanSearch, judul: "Paham trik spammer", teks: "Huruf aneh 𝐒𝐋𝐎𝐓, angka pengganti huruf, spasi di antara huruf, sampai nama situs di nama akun." },
  { ikon: ShieldCheck, judul: "Komentar normal aman", teks: "Komentar yang membahas atau mengkritik judol tidak disembunyikan. Yang meragukan masuk antrean review Anda." },
  { ikon: RotateCcw, judul: "Bisa dipulihkan", teks: "Komentar disembunyikan, bukan dihapus. Salah tangkap? Satu klik untuk memulihkannya." },
  { ikon: FlaskConical, judul: "Mode uji coba", teks: "Lihat dulu apa yang akan disembunyikan tanpa mengubah apa pun di YouTube." },
  { ikon: Inbox, judul: "Antrean review", teks: "Setujui, hapus, atau hapus + ban puluhan komentar sekaligus." },
  { ikon: Radio, judul: "Live chat", teks: "Pesan promosi saat siaran langsung dihapus dalam hitungan detik. Segera hadir." },
];

const FAQ = [
  {
    t: "Apakah komentar penonton saya bisa ikut terhapus?",
    j: "Kami merancang JudolGuard agar sangat hati-hati: hanya komentar dengan skor promosi judol yang sangat tinggi yang disembunyikan otomatis. Komentar yang membahas judol (berita, kritik, cerita) dilindungi. Semua yang disembunyikan bisa Anda pulihkan.",
  },
  {
    t: "Izin apa yang diminta dari akun YouTube saya?",
    j: "Izin mengelola akun YouTube (youtube.force-ssl), karena itulah izin yang diwajibkan YouTube untuk memoderasi komentar. JudolGuard tidak mengunggah, mengedit video, atau berkomentar atas nama Anda.",
  },
  {
    t: "Bagaimana cara berhenti?",
    j: "Putuskan channel di halaman Pengaturan. Izin dicabut dan data channel Anda di JudolGuard dihapus. Anda juga bisa mencabut akses dari pengaturan keamanan akun Google.",
  },
  {
    t: "Apa itu Jev?",
    j: "Jev adalah model AI dari TypeSafe yang memberi skor keputusan, bukan menulis teks. JudolGuard memakai skor itu bersama aturan yang bisa Anda atur sendiri.",
  },
];

export default function Beranda() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4 sm:px-6">
          <Logo />
          <nav className="ml-6 hidden gap-5 text-sm text-muted-foreground md:flex">
            <a href="#cara-kerja" className="hover:text-foreground">
              Cara kerja
            </a>
            <a href="#fitur" className="hover:text-foreground">
              Fitur
            </a>
            <a href="#tanya" className="hover:text-foreground">
              Tanya jawab
            </a>
          </nav>
          <div className="ml-auto flex items-center gap-1">
            <ThemeToggle />
            <Button asChild size="sm">
              <Link href="/masuk">Masuk</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="relative overflow-hidden">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,var(--color-accent),transparent_55%)]" />
          <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 md:py-24 lg:grid-cols-[1.1fr_1fr]">
            <div className="space-y-6">
              <Badge variant="secondary" className="px-3 py-1 text-sm">
                <Sparkles /> Untuk kreator YouTube Indonesia
              </Badge>
              <h1 className="text-4xl font-bold tracking-tight text-balance sm:text-5xl">
                Kolom komentar bersih dari spam <span className="text-primary">judi online</span>.
              </h1>
              <p className="max-w-xl text-lg text-pretty text-muted-foreground">
                JudolGuard memeriksa setiap komentar baru di channel Anda dan menyembunyikan promosi judol secara otomatis. Komentar
                penonton yang normal tetap tampil.
              </p>
              <div className="flex flex-wrap gap-3">
                <Button asChild size="lg">
                  <Link href="/masuk">
                    Mulai gratis <ArrowRight />
                  </Link>
                </Button>
                <Button asChild size="lg" variant="outline">
                  <a href="#cara-kerja">Lihat cara kerja</a>
                </Button>
              </div>
              <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
                {["Mulai dengan mode uji coba", "Bisa dipulihkan", "Putus kapan saja"].map((x) => (
                  <li key={x} className="flex items-center gap-1.5">
                    <Check className="size-4 text-primary" /> {x}
                  </li>
                ))}
              </ul>
            </div>

            <Card className="overflow-hidden shadow-xl shadow-primary/5">
              <div className="flex items-center justify-between border-b px-4 py-3 text-sm">
                <span className="font-medium">Komentar baru</span>
                <span className="text-xs text-muted-foreground">diperiksa otomatis</span>
              </div>
              <ul className="divide-y">
                {CONTOH.map((c) => (
                  <li key={c.nama} className="flex gap-3 px-4 py-3.5">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold">
                      {c.nama[0]}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-sm">
                        <span className="font-medium">{c.nama}</span>
                        {c.spam ? (
                          <Badge className="ml-auto">
                            <EyeOff /> Disembunyikan
                          </Badge>
                        ) : (
                          <Badge variant="success" className="ml-auto">
                            <Check /> Aman
                          </Badge>
                        )}
                      </div>
                      <p className={c.spam ? "mt-1 text-sm text-muted-foreground line-through decoration-muted-foreground/60" : "mt-1 text-sm"}>
                        {c.teks}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Skor promosi judol <span className="font-semibold text-foreground tabular-nums">{c.skor}%</span>
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </section>

        <section id="cara-kerja" className="border-t bg-muted/30">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Cara kerja</h2>
            <ol className="mt-8 grid gap-6 md:grid-cols-3">
              {[
                { j: "Hubungkan channel", t: "Masuk dengan Google dan beri izin moderasi komentar. Sekali saja." },
                { j: "Pilih mode", t: "Mulai dengan uji coba untuk melihat hasilnya, lalu nyalakan hapus otomatis saat Anda yakin." },
                { j: "Biarkan bekerja", t: "Komentar baru diperiksa setiap beberapa menit. Anda cukup sesekali melihat dasbor." },
              ].map((s, i) => (
                <li key={s.j} className="rounded-xl border bg-card p-6">
                  <span className="flex size-8 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                    {i + 1}
                  </span>
                  <h3 className="mt-4 font-semibold">{s.j}</h3>
                  <p className="mt-1.5 text-sm text-muted-foreground">{s.t}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="fitur" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Dibuat untuk pola spam judol di Indonesia</h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FITUR.map(({ ikon: Ikon, judul, teks }) => (
              <div key={judul} className="rounded-xl border p-5">
                <Ikon className="size-5 text-primary" />
                <h3 className="mt-3 font-semibold">{judul}</h3>
                <p className="mt-1.5 text-sm text-muted-foreground">{teks}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="tanya" className="border-t bg-muted/30">
          <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Tanya jawab</h2>
            <div className="mt-6 divide-y rounded-xl border bg-card">
              {FAQ.map((f) => (
                <details key={f.t} className="group px-5 py-4">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                    {f.t}
                    <span className="text-muted-foreground transition-transform group-open:rotate-45">+</span>
                  </summary>
                  <p className="mt-2 text-sm text-muted-foreground">{f.j}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-16 text-center sm:px-6">
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Siap membersihkan kolom komentar?</h2>
          <p className="mt-2 text-muted-foreground">Mulai dengan mode uji coba. Tidak ada yang berubah sampai Anda siap.</p>
          <Button asChild size="lg" className="mt-6">
            <Link href="/masuk">
              Mulai sekarang <ArrowRight />
            </Link>
          </Button>
        </section>
      </main>
      <KakiSitus />
    </div>
  );
}
