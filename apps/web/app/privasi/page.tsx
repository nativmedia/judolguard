import type { Metadata } from "next";
import { HalamanDokumen } from "@/components/halaman-dokumen";

export const metadata: Metadata = { title: "Kebijakan Privasi" };

/*
 * Isi halaman ini mengikuti YouTube API Services Developer Policies bagian III.A.2
 * (pemberitahuan memakai YouTube API Services, tautan Google Privacy Policy, data yang
 * diakses/disimpan/dibagikan, cookie, cara mencabut akses, kontak) dan III.E.4 (batas
 * penyimpanan 30 hari). Sumber: https://developers.google.com/youtube/terms/developer-policies
 * Kontak diambil dari env KONTAK_EMAIL. Tinjau dengan penasihat hukum sebelum rilis publik.
 */
export default function HalamanPrivasi() {
  const kontak = process.env.KONTAK_EMAIL;
  return (
    <HalamanDokumen judul="Kebijakan Privasi" diperbarui="16 Desember 2026">
      <p>
        JudolGuard (&ldquo;kami&rdquo;) membantu kreator YouTube menyembunyikan komentar promosi judi online di channel mereka. Halaman
        ini menjelaskan data apa yang kami akses, simpan, dan bagikan, serta bagaimana Anda mengendalikannya. Dengan memakai
        JudolGuard, Anda menyetujui kebijakan ini.
      </p>

      <h2>JudolGuard memakai YouTube API Services</h2>
      <p>
        JudolGuard memakai YouTube API Services untuk membaca dan memoderasi komentar di channel yang Anda hubungkan. Penggunaan
        data oleh Google diatur oleh{" "}
        <a href="http://www.google.com/policies/privacy" target="_blank" rel="noopener noreferrer">
          Kebijakan Privasi Google
        </a>
        .
      </p>

      <h2>Data yang kami akses dan simpan</h2>
      <ul>
        <li>
          <strong>Akun JudolGuard</strong>: nama, alamat email, dan foto profil dari akun Google yang Anda pakai untuk masuk.
        </li>
        <li>
          <strong>Channel YouTube</strong>: ID, nama, handle, dan gambar channel yang Anda hubungkan.
        </li>
        <li>
          <strong>Token akses YouTube</strong>: refresh token dari Google, disimpan terenkripsi (AES-256-GCM) dan hanya dipakai
          server kami untuk menjalankan moderasi.
        </li>
        <li>
          <strong>Komentar dan pesan live chat</strong> di channel Anda: teks, ID komentar, ID video, nama tampilan, handle, dan
          ID channel penulis, beserta judul video terkait.
        </li>
        <li>
          <strong>Komentar di video channel lain</strong> yang Anda minta periksa lewat fitur Cek video: judul dan gambar video, jumlah
          komentar yang dibaca, serta komentar yang terdeteksi promosi judi online atau perlu dicek (teks, ID komentar, nama
          tampilan, handle, waktu terbit). Komentar lain dari video itu hanya dibaca untuk dinilai, tidak disimpan.
        </li>
        <li>
          <strong>Hasil pemeriksaan</strong>: skor dari model, keputusan (dibiarkan, review, disembunyikan), dan riwayat aksi yang
          Anda lakukan.
        </li>
        <li>
          <strong>Pengaturan</strong> Anda: mode, ambang, daftar kata, dan daftar penulis.
        </li>
      </ul>
      <p>Kami tidak pernah meminta, mengumpulkan, atau menyimpan kata sandi akun Google atau YouTube Anda.</p>

      <h2>Cara kami memakai data</h2>
      <ul>
        <li>Memeriksa komentar baru dan menentukan apakah komentar itu promosi judi online.</li>
        <li>Memeriksa komentar satu video atas permintaan Anda (fitur Cek video) dan menampilkan laporannya kepada Anda.</li>
        <li>Menyembunyikan, memulihkan, atau mem-ban penulis komentar di channel Anda sesuai pengaturan dan perintah Anda.</li>
        <li>Menampilkan dasbor, riwayat aksi, dan antrean review kepada Anda.</li>
        <li>Menjaga keamanan dan kuota layanan (mis. mencatat pemakaian kuota YouTube API).</li>
      </ul>
      <p>Kami tidak menjual data, tidak memakainya untuk iklan, dan tidak menampilkan iklan pihak ketiga.</p>

      <h2>Pihak yang memproses data</h2>
      <ul>
        <li>
          <strong>Google / YouTube</strong>: sumber data komentar dan tempat aksi moderasi dijalankan.
        </li>
        <li>
          <strong>TypeSafe (model Jev) melalui OpenCode</strong>: teks komentar, nama tampilan penulis, dan judul video dikirim untuk
          dinilai. Data ini dipakai hanya untuk menghasilkan skor.
        </li>
        <li>
          <strong>Penyedia infrastruktur</strong> (database dan hosting aplikasi) yang menyimpan data atas nama kami.
        </li>
      </ul>
      <p>Kami tidak membagikan data Anda kepada pihak lain, kecuali bila diwajibkan hukum.</p>

      <h2>Cookie</h2>
      <p>
        Kami memakai cookie yang diperlukan agar Anda tetap masuk, untuk mengingat channel yang sedang Anda pilih, dan untuk
        mengamankan proses menghubungkan channel. Kami tidak memakai cookie iklan atau pelacak pihak ketiga.
      </p>

      <h2>Berapa lama data disimpan</h2>
      <ul>
        <li>Komentar, hasil pemeriksaan, dan data YouTube lain dihapus otomatis setelah 30 hari.</li>
        <li>
          Bila izin YouTube dicabut atau tidak bisa diperbarui lagi, data channel tersebut dihapus paling lambat 30 hari kemudian
          (biasanya dalam 7 hari).
        </li>
        <li>Bila Anda memutus channel di halaman Pengaturan, data channel itu langsung dihapus.</li>
      </ul>

      <h2>Kendali Anda</h2>
      <ul>
        <li>Putuskan channel kapan saja di halaman Pengaturan. Izin dicabut dan data channel dihapus.</li>
        <li>
          Selain cara di atas, Anda dapat mencabut akses JudolGuard ke data Anda melalui halaman setelan keamanan Google di{" "}
          <a href="https://security.google.com/settings/security/permissions" target="_blank" rel="noopener noreferrer">
            https://security.google.com/settings/security/permissions
          </a>
          .
        </li>
        <li>Untuk menghapus akun JudolGuard beserta seluruh datanya, hubungi kami di alamat di bawah.</li>
      </ul>

      <h2>Keamanan</h2>
      <p>
        Token disimpan terenkripsi, akses database dibatasi per pemilik channel, dan semua komunikasi memakai HTTPS. Tidak ada
        sistem yang 100% aman, tetapi kami berupaya melindungi data Anda dengan langkah yang wajar.
      </p>

      <h2>Hubungi kami</h2>
      <p>
        Pertanyaan atau keluhan tentang privasi:{" "}
        {kontak ? <a href={`mailto:${kontak}`}>{kontak}</a> : <em>(alamat email kontak belum diatur)</em>}.
      </p>
    </HalamanDokumen>
  );
}
