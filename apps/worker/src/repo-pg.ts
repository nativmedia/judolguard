/**
 * Implementasi Repo di atas Postgres (Supabase) dengan pustaka `postgres`.
 * Worker terhubung langsung ke database (bukan lewat PostgREST), sehingga RLS tidak berlaku
 * di sini; semua query wajib menyaring channel_id sendiri.
 */
import type { Sql } from "postgres";
import type { BarisAturanKata, BarisPengaturan, StatusChannel, StatusYouTube } from "@judolguard/db";
import type { EntriKuota, PenyimpananKuota, RingkasanKuota } from "@judolguard/youtube";
import type {
  ChannelPindai,
  KeputusanAntre,
  KeputusanBaru,
  KonteksChannel,
  PesanAnalisis,
  PesanBaru,
  Repo,
  ThreadDisimpan,
  ThreadRecheck,
} from "./repo.js";

type Json = Parameters<Sql["json"]>[0];
const iso = (d: Date | string | null | undefined): string | null =>
  d == null ? null : d instanceof Date ? d.toISOString() : new Date(d).toISOString();

export function buatRepoPg(sql: Sql): Repo {
  return {
    async channelJatuhTempo(intervalMenit, batas) {
      const r = await sql<{ id: string }[]>`
        select c.id
        from channels c
        join channel_settings s on s.channel_id = c.id
        where c.status = 'active' and c.onboarding_selesai and s.aktif and s.pantau_komentar
          and (c.last_comment_poll_at is null
               or c.last_comment_poll_at < now() - make_interval(mins => ${intervalMenit}::int))
        order by c.last_comment_poll_at nulls first
        limit ${batas}`;
      return r.map((x) => x.id);
    },

    async ambilChannel(id) {
      const [c] = await sql<
        {
          id: string;
          yt_channel_id: string;
          judul: string;
          status: StatusChannel;
          comment_cursor_published_at: Date | null;
          last_thread_recheck_at: Date | null;
        }[]
      >`select id, yt_channel_id, judul, status, comment_cursor_published_at, last_thread_recheck_at
        from channels where id = ${id}`;
      if (!c) return null;
      const hasil: ChannelPindai = {
        id: c.id,
        ytChannelId: c.yt_channel_id,
        judul: c.judul,
        status: c.status,
        cursorKomentar: iso(c.comment_cursor_published_at),
        lastThreadRecheckAt: iso(c.last_thread_recheck_at),
      };
      return hasil;
    },

    async ambilRahasia(channelId) {
      const [r] = await sql<{ refresh_token_enc: string }[]>`
        select refresh_token_enc from channel_secrets where channel_id = ${channelId}`;
      return r?.refresh_token_enc ?? null;
    },

    async setStatusChannel(id, status, pesan) {
      await sql`
        update channels set
          status_berubah_at = case when status is distinct from ${status} then now() else status_berubah_at end,
          status = ${status},
          status_pesan = ${pesan},
          updated_at = now()
        where id = ${id}`;
    },

    async catatPollKomentar(id, o) {
      await sql`
        update channels set
          last_comment_poll_at = now(),
          comment_cursor_published_at = coalesce(${o.cursor}::timestamptz, comment_cursor_published_at),
          last_thread_recheck_at = coalesce(${o.recheckAt ? o.recheckAt.toISOString() : null}::timestamptz, last_thread_recheck_at),
          updated_at = now()
        where id = ${id}`;
    },

    async ambilKonteks(channelId) {
      const [s] = await sql<BarisPengaturan[]>`select * from channel_settings where channel_id = ${channelId}`;
      if (!s) return null;
      const kata = await sql<BarisAturanKata[]>`select * from word_rules where channel_id = ${channelId}`;
      const penulis = await sql<{ jenis: "allow" | "block"; yt_author_channel_id: string | null; nama: string | null }[]>`
        select jenis, yt_author_channel_id, nama from author_rules where channel_id = ${channelId}`;
      const daftar = (j: "allow" | "block") =>
        penulis.filter((p) => p.jenis === j).flatMap((p) => [p.yt_author_channel_id, p.nama].filter((x): x is string => !!x));
      const k: KonteksChannel = {
        pengaturan: { ...s, ambang_hapus: Number(s.ambang_hapus), ambang_review: Number(s.ambang_review), ambang_membahas: Number(s.ambang_membahas) },
        aturanKata: [...kata],
        penulisAllow: daftar("allow"),
        penulisBlock: daftar("block"),
      };
      return k;
    },

    async judulVideo(ids) {
      if (ids.length === 0) return new Map();
      const r = await sql<{ yt_video_id: string; judul: string }[]>`
        select yt_video_id, judul from videos where yt_video_id = any(${ids}::text[])`;
      return new Map(r.map((x) => [x.yt_video_id, x.judul]));
    },

    async simpanVideo(channelId, video) {
      if (video.length === 0) return;
      const baris = video.map((v) => ({ yt_video_id: v.id, channel_id: channelId, judul: v.judul, published_at: v.publishedAt }));
      await sql`
        insert into videos ${sql(baris, "yt_video_id", "channel_id", "judul", "published_at")}
        on conflict (yt_video_id) do update set judul = excluded.judul, updated_at = now()`;
    },

    async simpanThread(channelId, thread: ThreadDisimpan[]) {
      if (thread.length === 0) return;
      const baris = thread.map((t) => ({
        yt_thread_id: t.id,
        channel_id: channelId,
        yt_video_id: t.videoId,
        published_at: t.publishedAt,
        total_reply_count: t.totalReplyCount,
        balasan_terperiksa: t.balasanTerperiksa,
      }));
      await sql`
        insert into comment_threads ${sql(baris, "yt_thread_id", "channel_id", "yt_video_id", "published_at", "total_reply_count", "balasan_terperiksa")}
        on conflict (yt_thread_id) do update set
          aktif_terakhir_at = case when excluded.total_reply_count > comment_threads.total_reply_count
                                   then now() else comment_threads.aktif_terakhir_at end,
          total_reply_count = excluded.total_reply_count,
          balasan_terperiksa = greatest(comment_threads.balasan_terperiksa, excluded.balasan_terperiksa),
          dicek_at = now()`;
    },

    async threadUntukDicek(channelId, sejak, batas) {
      const r = await sql<{ id: string; total_reply_count: number; balasan_terperiksa: number }[]>`
        select yt_thread_id as id, total_reply_count, balasan_terperiksa
        from comment_threads
        where channel_id = ${channelId} and aktif_terakhir_at >= ${sejak.toISOString()}::timestamptz
        order by aktif_terakhir_at desc
        limit ${batas}`;
      return r.map((x): ThreadRecheck => ({ id: x.id, totalReplyCount: x.total_reply_count, balasanTerperiksa: x.balasan_terperiksa }));
    },

    async simpanPesan(pesan: PesanBaru[]) {
      if (pesan.length === 0) return [];
      const baris = pesan.map((p) => ({
        channel_id: p.channelId,
        sumber: p.sumber,
        yt_id: p.ytId,
        yt_parent_id: p.ytParentId,
        yt_video_id: p.ytVideoId,
        author_channel_id: p.authorChannelId,
        author_nama: p.authorNama,
        author_handle: p.authorHandle,
        author_avatar_url: p.authorAvatarUrl,
        teks_asli: p.teksAsli,
        teks_normal: p.teksNormal,
        jejak: p.jejak,
        published_at: p.publishedAt,
      }));
      const r = await sql<{ id: string }[]>`
        insert into messages ${sql(
          baris,
          "channel_id",
          "sumber",
          "yt_id",
          "yt_parent_id",
          "yt_video_id",
          "author_channel_id",
          "author_nama",
          "author_handle",
          "author_avatar_url",
          "teks_asli",
          "teks_normal",
          "jejak",
          "published_at",
        )}
        on conflict (sumber, yt_id) do nothing
        returning id`;
      return r.map((x) => x.id);
    },

    async pesanUntukAnalisis(ids) {
      if (ids.length === 0) return [];
      return keAnalisis(
        await sql`
          select m.id, m.channel_id, m.sumber, m.yt_video_id, m.author_channel_id, m.author_nama, m.author_handle,
                 m.teks_asli, v.judul as judul_video
          from messages m
          left join videos v on v.yt_video_id = m.yt_video_id
          where m.id = any(${ids}::uuid[])
            and not exists (select 1 from decisions d where d.message_id = m.id)
          order by m.published_at nulls last`,
      );
    },

    async pesanTertunda(lebihLamaDetik, batas) {
      return keAnalisis(
        await sql`
          select m.id, m.channel_id, m.sumber, m.yt_video_id, m.author_channel_id, m.author_nama, m.author_handle,
                 m.teks_asli, v.judul as judul_video
          from messages m
          join channels c on c.id = m.channel_id and c.status = 'active'
          left join videos v on v.yt_video_id = m.yt_video_id
          where not exists (select 1 from decisions d where d.message_id = m.id)
            and m.created_at < now() - make_interval(secs => ${lebihLamaDetik}::int)
            and m.created_at > now() - interval '24 hours'
          order by m.created_at
          limit ${batas}`,
      );
    },

    async jumlahPelanggaran(channelId, authorChannelId) {
      const [r] = await sql<{ jumlah: number }[]>`
        select jumlah from author_strikes where channel_id = ${channelId} and author_channel_id = ${authorChannelId}`;
      return r?.jumlah ?? 0;
    },

    async simpanKeputusan(k: KeputusanBaru) {
      return sql.begin(async (tx) => {
        const [d] = await tx<{ id: string }[]>`
          insert into decisions (
            message_id, channel_id, model, jawaban, promosi, membahas, kategori, kategori_prob, nama_akun,
            versi_kebijakan, mode, aksi_kebijakan, aksi, alasan, eksekusi, status, target_yt, ban_penulis
          ) values (
            ${k.messageId}, ${k.channelId}, ${k.model}, ${k.jawaban == null ? null : tx.json(k.jawaban as Json)},
            ${k.promosi}, ${k.membahas}, ${k.kategori}, ${k.kategoriProb == null ? null : tx.json(k.kategoriProb as Json)},
            ${k.namaAkun}, ${k.versiKebijakan}, ${k.mode}, ${k.aksiKebijakan}, ${k.aksi}, ${k.alasan}::text[],
            ${k.eksekusi}, ${k.status}, ${k.targetYt}, ${k.banPenulis}
          )
          on conflict (message_id) do nothing
          returning id`;
        if (!d) {
          const [ada] = await tx<{ id: string }[]>`select id from decisions where message_id = ${k.messageId}`;
          return ada!.id;
        }
        await tx`update messages set prafilter = ${tx.json(k.prafilter as Json)} where id = ${k.messageId}`;
        await tx`
          insert into decision_log (decision_id, channel_id, jenis, detail)
          values (${d.id}, ${k.channelId}, 'dianalisis', ${tx.json({ aksi: k.aksi, status: k.status, alasan: k.alasan })})`;
        if (k.hitungPelanggaran && k.authorChannelId) {
          await tx`
            insert into author_strikes (channel_id, author_channel_id, jumlah)
            values (${k.channelId}, ${k.authorChannelId}, 1)
            on conflict (channel_id, author_channel_id)
            do update set jumlah = author_strikes.jumlah + 1, terakhir_at = now()`;
        }
        if (k.usage) {
          await tx`
            insert into jev_usage (channel_id, model, input_tokens, output_tokens)
            values (${k.channelId}, ${k.usage.model}, ${k.usage.inputTokens}, ${k.usage.outputTokens})`;
        }
        return d.id;
      });
    },

    async ambilAntre(batas) {
      const r = await sql<
        {
          id: string;
          channel_id: string;
          yt_id: string;
          author_channel_id: string | null;
          target_yt: StatusYouTube;
          ban_penulis: boolean;
          percobaan: number;
        }[]
      >`
        select d.id, d.channel_id, m.yt_id, m.author_channel_id, d.target_yt, d.ban_penulis, d.percobaan
        from decisions d
        join messages m on m.id = d.message_id
        join channels c on c.id = d.channel_id
        where d.status = 'antre' and d.target_yt is not null
          and (d.coba_lagi_at is null or d.coba_lagi_at <= now())
          and c.status = 'active'
          and m.sumber = 'komentar'
        order by d.created_at
        limit ${batas}`;
      return r.map(
        (x): KeputusanAntre => ({
          id: x.id,
          channelId: x.channel_id,
          ytCommentId: x.yt_id,
          authorChannelId: x.author_channel_id,
          targetYt: x.target_yt,
          banPenulis: x.ban_penulis,
          percobaan: x.percobaan,
        }),
      );
    },

    async tandaiDieksekusi(ids, statusYt, banPenulis) {
      if (ids.length === 0) return;
      await sql.begin(async (tx) => {
        const r = await tx<{ id: string; channel_id: string; author_channel_id: string | null }[]>`
          update decisions d set
            status = case when ${statusYt} = 'published' then 'dipulihkan' else 'dieksekusi' end,
            status_yt = ${statusYt},
            dieksekusi_at = now(),
            error = null,
            coba_lagi_at = null,
            updated_at = now()
          from messages m
          where d.id = any(${ids}::uuid[]) and d.status = 'antre' and m.id = d.message_id
          returning d.id, d.channel_id, m.author_channel_id`;
        if (r.length === 0) return;
        const log = r.map((x) => ({ decision_id: x.id, channel_id: x.channel_id, jenis: `dieksekusi_${statusYt}${banPenulis ? "_ban" : ""}` }));
        await tx`insert into decision_log ${tx(log, "decision_id", "channel_id", "jenis")}`;
        if (banPenulis && statusYt === "rejected") {
          const penulis = r.filter((x) => x.author_channel_id).map((x) => ({ channel_id: x.channel_id, author_channel_id: x.author_channel_id! }));
          const unik = [...new Map(penulis.map((p) => [`${p.channel_id}:${p.author_channel_id}`, p])).values()];
          if (unik.length) {
            await tx`
              insert into author_strikes (channel_id, author_channel_id, banned_at)
              select x.channel_id, x.author_channel_id, now()
              from jsonb_to_recordset(${tx.json(unik as Json)}) as x(channel_id uuid, author_channel_id text)
              on conflict (channel_id, author_channel_id) do update set banned_at = now(), terakhir_at = now()`;
          }
        }
      });
    },

    async tandaiGagal(ids, error, cobaLagiAt) {
      if (ids.length === 0) return;
      await sql`
        update decisions set
          status = case when ${cobaLagiAt ? "ulang" : "final"} = 'ulang' then 'antre' else 'gagal' end,
          error = ${error.slice(0, 500)},
          percobaan = percobaan + 1,
          coba_lagi_at = ${cobaLagiAt ? cobaLagiAt.toISOString() : null}::timestamptz,
          updated_at = now()
        where id = any(${ids}::uuid[]) and status = 'antre'`;
    },

    async tundaAntre(ids, cobaLagiAt, error) {
      if (ids.length === 0) return;
      await sql`
        update decisions set coba_lagi_at = ${cobaLagiAt.toISOString()}::timestamptz, error = ${error}, updated_at = now()
        where id = any(${ids}::uuid[]) and status = 'antre'`;
    },

    async klaimPemeriksaanVideo(batas) {
      const r = await sql<{ id: string; channel_id: string; yt_video_id: string }[]>`
        update video_checks set status = 'berjalan', mulai_at = now()
        where id in (
          select id from video_checks
          where status = 'antre' or (status = 'berjalan' and mulai_at < now() - interval '30 minutes')
          order by created_at
          limit ${batas}
          for update skip locked
        )
        returning id, channel_id, yt_video_id`;
      return r.map((x) => ({ id: x.id, channelId: x.channel_id, ytVideoId: x.yt_video_id }));
    },

    async selesaikanPemeriksaanVideo(id, h, item) {
      await sql.begin(async (tx) => {
        const [c] = await tx<{ channel_id: string }[]>`
          update video_checks set
            status = ${h.status}, milik_sendiri = ${h.milikSendiri}, judul_video = ${h.judulVideo},
            thumbnail_url = ${h.thumbnailUrl}, komentar_dibaca = ${h.komentarDibaca},
            komentar_baru = ${h.komentarBaru}, terpotong = ${h.terpotong}, judol = ${h.judol},
            review = ${h.review}, galat = ${h.galat}, selesai_at = now()
          where id = ${id}
          returning channel_id`;
        if (!c || item.length === 0) return;
        const baris = item.map((x) => ({
          check_id: id,
          channel_id: c.channel_id,
          yt_comment_id: x.ytCommentId,
          yt_parent_id: x.ytParentId,
          author_nama: x.authorNama,
          author_handle: x.authorHandle,
          teks: x.teks,
          published_at: x.publishedAt,
          hasil: x.hasil,
          promosi: x.promosi,
          alasan: x.alasan,
        }));
        await tx`insert into video_check_items ${tx(baris)} on conflict (check_id, yt_comment_id) do nothing`;
      });
    },

    async ringkasanVideo(channelId, ytVideoId) {
      const [r] = await sql<{ judol: number; review: number }[]>`
        select
          (count(*) filter (where d.aksi_kebijakan in ('hapus', 'hapus_ban')))::int as judol,
          (count(*) filter (where d.status = 'menunggu_review'))::int as review
        from decisions d
        join messages m on m.id = d.message_id
        where d.channel_id = ${channelId} and m.yt_video_id = ${ytVideoId}`;
      return { judol: r?.judol ?? 0, review: r?.review ?? 0 };
    },

    async catatPemakaianJev(channelId, u) {
      await sql`
        insert into jev_usage (channel_id, model, input_tokens, output_tokens)
        values (${channelId}, ${u.model}, ${u.inputTokens}, ${u.outputTokens})`;
    },

    async bersihkanDataLama() {
      const [r] = await sql<{ hasil: Record<string, number> }[]>`select public.bersihkan_data_kedaluwarsa() as hasil`;
      return r?.hasil ?? {};
    },

    async catatError(channelId, sumber, kode, pesan, konteks) {
      await sql`
        insert into error_log (channel_id, sumber, kode, pesan, konteks)
        values (${channelId}, ${sumber}, ${kode}, ${pesan.slice(0, 1000)}, ${konteks === undefined ? null : sql.json(konteks as Json)})`;
    },
  };
}

function keAnalisis(rows: readonly Record<string, unknown>[]): PesanAnalisis[] {
  return rows.map((r) => ({
    id: r.id as string,
    channelId: r.channel_id as string,
    sumber: r.sumber as PesanAnalisis["sumber"],
    ytVideoId: (r.yt_video_id as string | null) ?? null,
    authorChannelId: (r.author_channel_id as string | null) ?? null,
    authorNama: (r.author_nama as string) ?? "",
    authorHandle: (r.author_handle as string | null) ?? null,
    teksAsli: r.teks_asli as string,
    judulVideo: (r.judul_video as string | null) ?? null,
  }));
}

/** Penyimpanan kuota di tabel quota_harian + quota_ledger. Atomik antar banyak worker. */
export function buatPenyimpananKuotaPg(sql: Sql): PenyimpananKuota {
  return {
    async pesan(hariPt, unit, batasHarian, batasEfektif) {
      const [r] = await sql<{ ok: boolean }[]>`
        select public.pesan_kuota(${hariPt}::date, ${unit}::int, ${batasHarian}::int, ${batasEfektif}::int) as ok`;
      return r?.ok === true;
    },
    async catat(e: EntriKuota) {
      await sql`
        insert into quota_ledger (hari_pt, method, unit, channel_id, prioritas, sukses, kode_error)
        values (${e.hariPt}::date, ${e.method}, ${e.unit}, ${e.channelId}, ${e.prioritas}, ${e.sukses}, ${e.kodeError})`;
    },
    async tandaiHabis(hariPt, batasHarian) {
      await sql`select public.tandai_kuota_habis(${hariPt}::date, ${batasHarian}::int)`;
    },
    async ringkasan(hariPt, batasHarian): Promise<RingkasanKuota> {
      const [r] = await sql<{ terpakai: number; batas: number; habis_at: Date | null }[]>`
        select terpakai, batas, habis_at from quota_harian where hari_pt = ${hariPt}::date`;
      return { hariPt, terpakai: r?.terpakai ?? 0, batas: r?.batas ?? batasHarian, habis: !!r?.habis_at };
    },
  };
}
