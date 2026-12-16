-- =====================================================================
-- Fitur "Cek video": kreator meminta pemeriksaan semua komentar di satu video
-- miliknya (termasuk video lama yang tidak tersentuh pemindaian rutin).
-- Web memanggil minta_periksa_video(); worker mengklaim baris berstatus 'antre',
-- membaca komentar, menganalisis, lalu mengisi ringkasan. Lihat docs/keputusan/0007.
-- =====================================================================
create table public.video_checks (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.channels (id) on delete cascade,
  yt_video_id text not null check (yt_video_id ~ '^[A-Za-z0-9_-]{11}$'),
  status text not null default 'antre' check (status in ('antre', 'berjalan', 'selesai', 'gagal')),
  -- true: video milik channel ini, komentar ditangani sesuai mode. false: video channel lain,
  -- hanya laporan (YouTube hanya mengizinkan pemilik channel memoderasi). null: belum diketahui.
  milik_sendiri boolean,
  judul_video text,
  thumbnail_url text,
  -- Jumlah komentar + balasan yang dibaca dari YouTube, dan yang baru pertama kali dianalisis.
  komentar_dibaca integer not null default 0,
  komentar_baru integer not null default 0,
  -- true bila video punya lebih banyak komentar daripada batas halaman per pemeriksaan.
  terpotong boolean not null default false,
  -- Ringkasan saat pemeriksaan selesai (semua komentar video ini yang pernah dianalisis).
  judol integer not null default 0,
  review integer not null default 0,
  galat text,
  created_at timestamptz not null default now(),
  mulai_at timestamptz,
  selesai_at timestamptz
);
create index video_checks_channel_idx on public.video_checks (channel_id, created_at desc);
create index video_checks_antre_idx on public.video_checks (created_at) where status in ('antre', 'berjalan');
-- Satu video tidak diperiksa dua kali bersamaan.
create unique index video_checks_aktif_unik on public.video_checks (channel_id, yt_video_id)
  where status in ('antre', 'berjalan');

alter table public.video_checks enable row level security;
revoke all on public.video_checks from anon, authenticated;
grant all on public.video_checks to service_role;
grant select on public.video_checks to authenticated;
create policy video_checks_baca on public.video_checks for select to authenticated
  using (channel_id in (select id from public.channels where owner_id = (select auth.uid())));

-- Laporan untuk video channel lain: hanya komentar yang terdeteksi judol atau perlu dicek
-- yang disimpan (komentar aman tidak disimpan). Ikut terhapus bersama pemeriksaannya.
create table public.video_check_items (
  id bigint generated always as identity primary key,
  check_id uuid not null references public.video_checks (id) on delete cascade,
  channel_id uuid not null references public.channels (id) on delete cascade,
  yt_comment_id text not null,
  yt_parent_id text,
  author_nama text not null,
  author_handle text,
  teks text not null,
  published_at timestamptz,
  hasil text not null check (hasil in ('judol', 'review')),
  promosi real,
  alasan text[] not null default '{}',
  unique (check_id, yt_comment_id)
);
create index video_check_items_check_idx on public.video_check_items (check_id);

alter table public.video_check_items enable row level security;
revoke all on public.video_check_items from anon, authenticated;
grant all on public.video_check_items to service_role;
grant select on public.video_check_items to authenticated;
create policy video_check_items_baca on public.video_check_items for select to authenticated
  using (channel_id in (select id from public.channels where owner_id = (select auth.uid())));

-- Permintaan dari web. Batas 20 pemeriksaan per channel per 24 jam untuk menahan biaya Jev
-- dan kuota YouTube.
create function public.minta_periksa_video(p_channel uuid, p_video text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_status text;
  v_jumlah integer;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'Harus masuk terlebih dahulu' using errcode = '42501';
  end if;
  if p_video is null or p_video !~ '^[A-Za-z0-9_-]{11}$' then
    raise exception 'ID video tidak valid' using errcode = '22023';
  end if;
  select c.status into v_status from public.channels c where c.id = p_channel and c.owner_id = v_uid;
  if not found then
    raise exception 'Channel tidak ditemukan' using errcode = '42501';
  end if;
  if v_status <> 'active' then
    raise exception 'Channel perlu dihubungkan ulang sebelum memeriksa video' using errcode = '55000';
  end if;
  if exists (
    select 1 from public.video_checks
    where channel_id = p_channel and yt_video_id = p_video and status in ('antre', 'berjalan')
  ) then
    raise exception 'Video ini sedang diperiksa' using errcode = '23505';
  end if;
  select count(*) into v_jumlah from public.video_checks
  where channel_id = p_channel and created_at > now() - interval '24 hours';
  if v_jumlah >= 20 then
    raise exception 'Batas 20 pemeriksaan video per 24 jam sudah tercapai' using errcode = '54000';
  end if;

  insert into public.video_checks (channel_id, yt_video_id) values (p_channel, p_video) returning id into v_id;
  perform pg_notify('judolguard_periksa', v_id::text);
  return v_id;
end;
$$;
revoke all on function public.minta_periksa_video(uuid, text) from public, anon;
grant execute on function public.minta_periksa_video(uuid, text) to authenticated, service_role;

-- Retensi: riwayat cek video ikut dihapus setelah 30 hari (keputusan 0005).
create or replace function public.bersihkan_data_kedaluwarsa(p_hari integer default 30, p_hari_dicabut integer default 7)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_channel integer;
  v_pesan integer;
  v_thread integer;
  v_video integer;
  v_strike integer;
  v_galat integer;
  v_ledger integer;
  v_cek integer;
begin
  delete from public.channels
  where status = 'revoked'
    and coalesce(status_berubah_at, updated_at) < now() - make_interval(days => p_hari_dicabut);
  get diagnostics v_channel = row_count;

  -- Menghapus pesan ikut menghapus keputusan dan log keputusannya (cascade).
  delete from public.messages where created_at < now() - make_interval(days => p_hari);
  get diagnostics v_pesan = row_count;

  delete from public.comment_threads where aktif_terakhir_at < now() - make_interval(days => p_hari);
  get diagnostics v_thread = row_count;

  delete from public.videos where updated_at < now() - make_interval(days => p_hari);
  get diagnostics v_video = row_count;

  delete from public.author_strikes where terakhir_at < now() - make_interval(days => p_hari);
  get diagnostics v_strike = row_count;

  delete from public.error_log where created_at < now() - make_interval(days => p_hari);
  get diagnostics v_galat = row_count;

  -- Riwayat "Cek video" memuat judul, gambar video, dan isi laporan (data API).
  -- video_check_items ikut terhapus (cascade).
  delete from public.video_checks where created_at < now() - make_interval(days => p_hari);
  get diagnostics v_cek = row_count;

  -- Ledger kuota tidak memuat data YouTube; disimpan 90 hari untuk dasbor admin.
  delete from public.quota_ledger where created_at < now() - interval '90 days';
  get diagnostics v_ledger = row_count;
  delete from public.quota_harian where hari_pt < (now() - interval '90 days')::date;

  return jsonb_build_object(
    'channel_dicabut', v_channel, 'pesan', v_pesan, 'thread', v_thread, 'video', v_video,
    'pelanggaran', v_strike, 'log_galat', v_galat, 'ledger_kuota', v_ledger, 'cek_video', v_cek
  );
end;
$$;
revoke all on function public.bersihkan_data_kedaluwarsa(integer, integer) from public, anon, authenticated;
grant execute on function public.bersihkan_data_kedaluwarsa(integer, integer) to service_role;
