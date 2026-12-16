import Link from "next/link";
import type { Metadata } from "next";
import { HalamanDokumen } from "@/components/halaman-dokumen";

export const metadata: Metadata = { title: "Ketentuan Layanan" };

/* Mengikuti YouTube API Services Developer Policies III.A.1: tautan dan pernyataan terikat Persyaratan Layanan YouTube. */
export default function HalamanKetentuan() {
  const kontak = process.env.KONTAK_EMAIL;
  return (
    <HalamanDokumen judul="Ketentuan Layanan" diperbarui="16 Desember 2026">
      <p>
        Ketentuan ini mengatur penggunaan JudolGuard. Dengan masuk atau memakai JudolGuard, Anda menyetujui ketentuan ini dan{" "}
        <Link href="/privasi">Kebijakan Privasi</Link> kami.
      </p>

      <h2>Persyaratan Layanan YouTube</h2>
      <p>
        JudolGuard memakai YouTube API Services. Dengan memakai JudolGuard, Anda setuju untuk terikat oleh{" "}
        <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer">
          Persyaratan Layanan YouTube
        </a>
        .
      </p>

      <h2>Layanan</h2>
      <ul>
        <li>
          JudolGuard memeriksa komentar di channel yang Anda hubungkan dan, sesuai pengaturan Anda, menyembunyikan, memulihkan,
          atau mem-ban penulis komentar.
        </li>
        <li>
          Deteksi memakai model AI dan aturan otomatis. Hasilnya bisa keliru. Anda bertanggung jawab memilih mode dan ambang yang
          sesuai, dan dapat memulihkan komentar yang disembunyikan.
        </li>
        <li>
          Komentar yang ditolak beserta ban penulis (aksi &ldquo;Hapus + Ban&rdquo;, &ldquo;Ban&rdquo;, atau ban otomatis) tidak bisa
          dipulihkan karena aturan YouTube.
        </li>
      </ul>

      <h2>Kewajiban Anda</h2>
      <ul>
        <li>Hanya menghubungkan channel yang Anda miliki atau kelola dengan izin.</li>
        <li>Tidak memakai JudolGuard untuk melecehkan, membungkam kritik secara tidak wajar, atau melanggar hukum.</li>
        <li>Menjaga keamanan akun Google Anda.</li>
      </ul>

      <h2>Ketersediaan</h2>
      <p>
        Layanan bergantung pada YouTube API, termasuk batas kuota harian. Pemeriksaan bisa tertunda atau berhenti sementara bila
        kuota habis atau layanan pihak ketiga terganggu. Layanan disediakan &ldquo;sebagaimana adanya&rdquo;.
      </p>

      <h2>Penghentian</h2>
      <p>
        Anda dapat berhenti kapan saja dengan memutus channel di Pengaturan. Kami dapat menangguhkan akun yang melanggar ketentuan
        ini.
      </p>

      <h2>Perubahan</h2>
      <p>Kami dapat memperbarui ketentuan ini. Perubahan penting akan diberitahukan di aplikasi.</p>

      <h2>Kontak</h2>
      <p>{kontak ? <a href={`mailto:${kontak}`}>{kontak}</a> : <em>(alamat email kontak belum diatur)</em>}</p>
    </HalamanDokumen>
  );
}
