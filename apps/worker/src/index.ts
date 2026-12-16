/**
 * Titik masuk worker JudolGuard.
 *
 * Antrean pg-boss:
 *   jadwal-komentar   tiap menit: kirim pindai-komentar untuk channel yang jatuh tempo
 *   pindai-komentar   per channel (stately + singletonKey: tidak dobel per channel)
 *   eksekusi-aksi     singleton: ubah status komentar di YouTube (tiap menit + saat ada NOTIFY)
 *   analisis-tertunda tiap 5 menit: ulangi analisis pesan yang sempat gagal (mis. Jev down)
 *   bersihkan-data    tiap hari 03.00 WIB: hapus data YouTube > 30 hari (kebijakan YouTube API)
 *   periksa-video     tiap menit + saat ada NOTIFY judolguard_periksa: fitur "Cek video"
 *
 * Web memanggil fungsi ajukan_aksi() yang mengirim NOTIFY judolguard_aksi; worker LISTEN
 * dan langsung menjalankan eksekusi agar "Pulihkan" terasa cepat.
 */
import { fileURLToPath } from "node:url";
import { config as muatEnv } from "dotenv";
// .env di folder kerja dulu, lalu .env di root monorepo (satu file untuk web, worker, dan skrip).
// dotenv tidak menimpa variabel yang sudah ada, jadi env dari platform hosting tetap menang.
muatEnv();
muatEnv({ path: fileURLToPath(new URL("../../../.env", import.meta.url)) });
import postgres from "postgres";
import { PgBoss } from "pg-boss";
import { buatKlienJev } from "@judolguard/core";
import { bacaKunci, buatKlienYouTube, PencatatKuota } from "@judolguard/youtube";
import { analisisDaftar } from "./analisis.js";
import { OPSI_BAWAAN, type DepsWorker } from "./deps.js";
import { jalankanAntrean } from "./eksekutor.js";
import { bacaEnv } from "./env.js";
import { pindaiKomentar } from "./komentar.js";
import { periksaVideo } from "./periksa-video.js";
import { buatLog } from "./log.js";
import { buatPenyimpananKuotaPg, buatRepoPg } from "./repo-pg.js";
import { PenyediaToken } from "./token.js";

const ANTRE = {
  jadwal: "jadwal-komentar",
  pindai: "pindai-komentar",
  eksekusi: "eksekusi-aksi",
  tertunda: "analisis-tertunda",
  bersihkan: "bersihkan-data",
  periksa: "periksa-video",
} as const;

async function utama() {
  const env = bacaEnv();
  const log = buatLog();
  const sql = postgres(env.DATABASE_URL, { max: 10, onnotice: () => {} });
  const repo = buatRepoPg(sql);
  const kuota = new PencatatKuota({ penyimpanan: buatPenyimpananKuotaPg(sql), batasHarian: env.YT_KUOTA_HARIAN });
  const token = new PenyediaToken(
    repo,
    { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET },
    bacaKunci(env.TOKEN_ENC_KEY),
  );
  const jev = buatKlienJev({ apiKey: env.OPENCODE_API_KEY, url: env.JEV_BASE_URL, model: env.JEV_MODEL });

  const deps: DepsWorker = {
    repo,
    jev,
    log,
    sekarang: () => new Date(),
    opsi: { ...OPSI_BAWAAN, jevKonkurensi: env.JEV_KONKURENSI },
    youtube: (channelId) =>
      buatKlienYouTube({ channelId, kuota, aksesToken: (paksa) => token.untuk(channelId, paksa) }),
  };

  const boss = new PgBoss({ connectionString: env.DATABASE_URL, application_name: "judolguard-worker" });
  boss.on("error", (e: unknown) => log.galat("pg-boss", { galat: e as Error }));
  await boss.start();

  await boss.createQueue(ANTRE.jadwal, { policy: "singleton", retryLimit: 0, expireInSeconds: 120 });
  await boss.createQueue(ANTRE.pindai, { policy: "stately", retryLimit: 1, retryDelay: 60, expireInSeconds: 600 });
  await boss.createQueue(ANTRE.eksekusi, { policy: "singleton", retryLimit: 2, retryDelay: 30, expireInSeconds: 600 });
  await boss.createQueue(ANTRE.tertunda, { policy: "singleton", retryLimit: 0, expireInSeconds: 900 });

  await boss.schedule(ANTRE.jadwal, "* * * * *");
  await boss.schedule(ANTRE.eksekusi, "* * * * *");
  await boss.schedule(ANTRE.tertunda, "*/5 * * * *");
  await boss.createQueue(ANTRE.bersihkan, { policy: "singleton", retryLimit: 2, retryDelay: 600, expireInSeconds: 1800 });
  await boss.schedule(ANTRE.bersihkan, "0 20 * * *"); // 20.00 UTC = 03.00 WIB

  await boss.work(ANTRE.jadwal, async () => {
    const ids = await repo.channelJatuhTempo(env.INTERVAL_KOMENTAR_MENIT, env.MAKS_CHANNEL_PER_PUTARAN);
    for (const channelId of ids) await boss.send(ANTRE.pindai, { channelId }, { singletonKey: channelId });
    if (ids.length) log.info("jadwal pindai", { jumlah: ids.length });
  });

  await boss.work<{ channelId: string }>(ANTRE.pindai, { localConcurrency: 4 }, async ([job]) => {
    if (!job) return;
    const h = await pindaiKomentar(deps, job.data.channelId);
    if (h.antre > 0) await boss.send(ANTRE.eksekusi, {});
  });

  await boss.work(ANTRE.eksekusi, async () => {
    await jalankanAntrean(deps);
  });

  await boss.work(ANTRE.tertunda, async () => {
    const pesan = await repo.pesanTertunda(120, 200);
    if (pesan.length === 0) return;
    const h = await analisisDaftar(deps, pesan);
    log.info("analisis tertunda", { ...h });
    if (h.antre > 0) await boss.send(ANTRE.eksekusi, {});
  });

  // Cek video atas permintaan kreator (minta_periksa_video -> NOTIFY judolguard_periksa).
  await boss.createQueue(ANTRE.periksa, { policy: "singleton", retryLimit: 0, expireInSeconds: 1800 });
  await boss.schedule(ANTRE.periksa, "* * * * *");
  await boss.work(ANTRE.periksa, async () => {
    for (;;) {
      const [p] = await repo.klaimPemeriksaanVideo(1);
      if (!p) break;
      const h = await periksaVideo(deps, p);
      if (h.antre > 0) await boss.send(ANTRE.eksekusi, {});
    }
  });

  await boss.work(ANTRE.bersihkan, async () => {
    const hasil = await repo.bersihkanDataLama();
    log.info("pembersihan data lama", hasil);
  });

  // Permintaan dari web (ajukan_aksi) -> eksekusi segera.
  await sql.listen("judolguard_aksi", () => {
    boss.send(ANTRE.eksekusi, {}).catch((e) => log.galat("kirim eksekusi", { galat: e as Error }));
  });
  await sql.listen("judolguard_periksa", () => {
    boss.send(ANTRE.periksa, {}).catch((e) => log.galat("kirim periksa video", { galat: e as Error }));
  });

  // Ringkasan kuota tiap 10 menit untuk log.
  const timer = setInterval(() => {
    kuota.ringkasan().then((r) => log.info("kuota", { ...r })).catch(() => {});
  }, 10 * 60_000);

  log.info("worker berjalan", { intervalKomentarMenit: env.INTERVAL_KOMENTAR_MENIT, kuotaHarian: env.YT_KUOTA_HARIAN });

  const berhenti = async (sinyal: string) => {
    log.info("worker berhenti", { sinyal });
    clearInterval(timer);
    await boss.stop().catch(() => {});
    await sql.end({ timeout: 5 }).catch(() => {});
    process.exit(0);
  };
  process.on("SIGTERM", () => void berhenti("SIGTERM"));
  process.on("SIGINT", () => void berhenti("SIGINT"));
}

utama().catch((e) => {
  // Pesan env sudah aman (tanpa nilai). Galat lain dicetak tanpa stack yang bisa memuat data.
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
