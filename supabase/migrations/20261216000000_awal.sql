-- JudolGuard, migrasi awal (Fase 2).
-- Jalankan dengan Supabase CLI (`supabase db push`) atau tempel di SQL Editor Supabase.
--
-- Prinsip keamanan:
-- * Semua tabel memakai RLS. Kreator hanya melihat baris milik channel-nya sendiri.
-- * Hak akses ditulis eksplisit per tabel (revoke dulu, lalu grant seperlunya), tidak
--   bergantung pada default privilege Supabase.
-- * channel_secrets, kuota, biaya Jev, dan log error tidak bisa dibaca pengguna sama sekali;
--   hanya worker (koneksi Postgres langsung) dan server (service role).
-- * Perubahan status moderasi dari web lewat fungsi ajukan_aksi(), bukan update tabel langsung.

-- =====================================================================
-- Paket langganan (struktur saja, belum ada pembayaran)
-- =====================================================================
create table public.plans (
  id text primary key,
  nama text not null,
  batas jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

insert into public.plans (id, nama, batas) values
  ('gratis', 'Gratis', '{"maks_channel": 1, "live_chat": true}'),
  ('pro', 'Pro', '{"maks_channel": 5, "live_chat": true}');

-- =====================================================================
-- Profil pengguna (1:1 dengan auth.users)
-- =====================================================================
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nama text,
  email text,
  avatar_url text,
  role text not null default 'creator' check (role in ('creator', 'admin')),
  plan_id text not null default 'gratis' references public.plans (id),
  created_at timestamptz not null default now()
);

create function public.tangani_pengguna_baru() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, nama, email, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.email,
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger saat_pengguna_baru
  after insert on auth.users
  for each row execute function public.tangani_pengguna_baru();

-- =====================================================================
-- Channel YouTube yang dihubungkan
-- =====================================================================
create table public.channels (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  yt_channel_id text not null unique,
  judul text not null,
  handle text,
  thumbnail_url text,
  -- active: dipantau. revoked: izin dicabut / token kedaluwarsa, perlu hubungkan ulang.
  -- no_permission: akun tidak punya izin moderasi. error: masalah lain (lihat status_pesan).
  status text not null default 'active'
    check (status in ('active', 'revoked', 'no_permission', 'error')),
  status_pesan text,
  status_berubah_at timestamptz,
  onboarding_selesai boolean not null default false,
  last_comment_poll_at timestamptz,
  -- Waktu terbit komentar teratas terbaru yang sudah diperiksa (watermark polling).
  comment_cursor_published_at timestamptz,
  last_thread_recheck_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index channels_owner_idx on public.channels (owner_id);

-- Refresh token terenkripsi AES-256-GCM (format "v1:iv:tag:ciphertext", base64url).
-- Tidak ada policy RLS: tidak bisa dibaca pengguna, hanya worker/server.
create table public.channel_secrets (
  channel_id uuid primary key references public.channels (id) on delete cascade,
  refresh_token_enc text not null,
  scopes text[] not null default '{}',
  updated_at timestamptz not null default now()
);

create table public.channel_settings (
  channel_id uuid primary key references public.channels (id) on delete cascade,
  -- false = pemantauan dijeda oleh kreator.
  aktif boolean not null default true,
  mode text not null default 'dry_run' check (mode in ('auto', 'review', 'dry_run')),
  ambang_hapus double precision not null default 0.9 check (ambang_hapus between 0.5 and 1),
  ambang_review double precision not null default 0.6 check (ambang_review between 0 and 1),
  ambang_membahas double precision not null default 0.3 check (ambang_membahas between 0 and 1),
  review_spam_lain boolean not null default false,
  pantau_komentar boolean not null default true,
  pantau_live boolean not null default true,
  auto_ban boolean not null default false,
  auto_ban_setelah integer not null default 3 check (auto_ban_setelah between 1 and 50),
  pakai_aturan_bawaan boolean not null default true,
  updated_at timestamptz not null default now(),
  constraint ambang_review_maks_hapus check (ambang_review <= ambang_hapus)
);

-- Kata/pola milik kreator. blocklist = hapus tanpa Jev, allowlist = redam tanda pra-filter,
-- prafilter = hanya menandai (Jev tetap yang memutuskan).
create table public.word_rules (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.channels (id) on delete cascade,
  jenis text not null check (jenis in ('prafilter', 'blocklist', 'allowlist')),
  cocok text not null default 'mengandung' check (cocok in ('persis', 'mengandung', 'regex')),
  target text not null default 'teks' check (target in ('teks', 'penulis')),
  pola text not null check (char_length(pola) between 1 and 200),
  bobot text not null default 'kuat' check (bobot in ('kuat', 'lemah')),
  label text check (label is null or char_length(label) <= 100),
  created_at timestamptz not null default now(),
  unique (channel_id, jenis, cocok, target, pola)
);
create index word_rules_channel_idx on public.word_rules (channel_id);

-- Penulis yang selalu dibiarkan (allow) atau selalu dihapus (block).
create table public.author_rules (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.channels (id) on delete cascade,
  jenis text not null check (jenis in ('allow', 'block')),
  yt_author_channel_id text,
  nama text check (nama is null or char_length(nama) <= 200),
  created_at timestamptz not null default now(),
  check (yt_author_channel_id is not null or nama is not null),
  unique (channel_id, yt_author_channel_id)
);
create index author_rules_channel_idx on public.author_rules (channel_id);

-- =====================================================================
-- Data YouTube
-- =====================================================================
create table public.videos (
  yt_video_id text primary key,
  channel_id uuid not null references public.channels (id) on delete cascade,
  judul text not null,
  published_at timestamptz,
  updated_at timestamptz not null default now()
);
create index videos_channel_idx on public.videos (channel_id);

-- Thread komentar yang dipantau balasannya (ID thread = ID komentar teratas).
create table public.comment_threads (
  yt_thread_id text primary key,
  channel_id uuid not null references public.channels (id) on delete cascade,
  yt_video_id text,
  published_at timestamptz,
  total_reply_count integer not null default 0,
  balasan_terperiksa integer not null default 0,
  aktif_terakhir_at timestamptz not null default now(),
  dicek_at timestamptz not null default now()
);
create index comment_threads_recheck_idx on public.comment_threads (channel_id, aktif_terakhir_at desc);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.channels (id) on delete cascade,
  sumber text not null check (sumber in ('komentar', 'live_chat')),
  yt_id text not null,
  yt_parent_id text,
  yt_video_id text,
  author_channel_id text,
  author_nama text not null default '',
  author_handle text,
  author_avatar_url text,
  teks_asli text not null,
  teks_normal text not null,
  jejak text[] not null default '{}',
  prafilter jsonb not null default '[]'::jsonb,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  unique (sumber, yt_id)
);
create index messages_channel_created_idx on public.messages (channel_id, created_at desc);

-- Keputusan per pesan. status:
--   tercatat         keputusan biarkan, atau hapus di mode dry_run (tidak dieksekusi)
--   menunggu_review  masuk antrean review kreator
--   antre            menunggu worker mengubah status di YouTube (target_yt)
--   dieksekusi       status YouTube sudah diubah (heldForReview / rejected)
--   gagal            gagal diubah (lihat error); bisa diajukan ulang
--   dipulihkan       dikembalikan ke published
--   disetujui        kreator menyatakan aman
create table public.decisions (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null unique references public.messages (id) on delete cascade,
  channel_id uuid not null references public.channels (id) on delete cascade,
  model text,
  jawaban jsonb,
  promosi double precision,
  membahas double precision,
  kategori text,
  kategori_prob jsonb,
  nama_akun double precision,
  versi_kebijakan text not null,
  mode text not null check (mode in ('auto', 'review', 'dry_run')),
  aksi_kebijakan text not null check (aksi_kebijakan in ('biarkan', 'review', 'hapus', 'hapus_ban')),
  aksi text not null check (aksi in ('biarkan', 'review', 'hapus', 'hapus_ban')),
  alasan text[] not null default '{}',
  eksekusi boolean not null default false,
  status text not null
    check (status in ('tercatat', 'menunggu_review', 'antre', 'dieksekusi', 'gagal', 'dipulihkan', 'disetujui')),
  -- Status yang ingin dipasang worker di YouTube saat status = antre.
  target_yt text check (target_yt in ('published', 'heldForReview', 'rejected')),
  ban_penulis boolean not null default false,
  -- Status terakhir yang diketahui di YouTube (null = published / belum pernah diubah).
  status_yt text check (status_yt in ('published', 'heldForReview', 'rejected')),
  dieksekusi_at timestamptz,
  error text,
  percobaan integer not null default 0,
  coba_lagi_at timestamptz,
  ditinjau_oleh uuid references public.profiles (id) on delete set null,
  ditinjau_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index decisions_channel_created_idx on public.decisions (channel_id, created_at desc);
create index decisions_antre_idx on public.decisions (status, coba_lagi_at) where status = 'antre';
create index decisions_review_idx on public.decisions (channel_id, created_at desc) where status = 'menunggu_review';

-- Riwayat tindakan atas sebuah keputusan (otomatis maupun oleh kreator).
create table public.decision_log (
  id bigint generated always as identity primary key,
  decision_id uuid not null references public.decisions (id) on delete cascade,
  channel_id uuid not null references public.channels (id) on delete cascade,
  jenis text not null,
  oleh uuid references public.profiles (id) on delete set null,
  detail jsonb,
  created_at timestamptz not null default now()
);
create index decision_log_decision_idx on public.decision_log (decision_id);

create table public.author_strikes (
  channel_id uuid not null references public.channels (id) on delete cascade,
  author_channel_id text not null,
  jumlah integer not null default 0,
  terakhir_at timestamptz not null default now(),
  banned_at timestamptz,
  primary key (channel_id, author_channel_id)
);

-- =====================================================================
-- Operasional: kuota YouTube, biaya Jev, log error (hanya worker/admin)
-- =====================================================================
-- Satu baris per hari waktu Pasifik (kuota YouTube reset tengah malam PT).
create table public.quota_harian (
  hari_pt date primary key,
  terpakai integer not null default 0,
  batas integer not null,
  habis_at timestamptz
);

create table public.quota_ledger (
  id bigint generated always as identity primary key,
  hari_pt date not null,
  method text not null,
  unit integer not null,
  channel_id uuid references public.channels (id) on delete set null,
  prioritas text not null,
  sukses boolean not null,
  kode_error text,
  created_at timestamptz not null default now()
);
create index quota_ledger_hari_idx on public.quota_ledger (hari_pt);

create table public.jev_usage (
  id bigint generated always as identity primary key,
  hari date not null default current_date,
  channel_id uuid references public.channels (id) on delete set null,
  model text not null,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  created_at timestamptz not null default now()
);
create index jev_usage_hari_idx on public.jev_usage (hari);

create table public.error_log (
  id bigint generated always as identity primary key,
  channel_id uuid references public.channels (id) on delete set null,
  sumber text not null,
  kode text,
  pesan text not null,
  konteks jsonb,
  created_at timestamptz not null default now()
);
create index error_log_created_idx on public.error_log (created_at desc);

-- =====================================================================
-- Statistik untuk dasbor (RLS tetap berlaku karena security_invoker)
-- =====================================================================
create view public.statistik_harian with (security_invoker = true) as
select
  d.channel_id,
  (d.created_at at time zone 'Asia/Jakarta')::date as hari,
  count(*)::int as diperiksa,
  (count(*) filter (where d.status_yt in ('heldForReview', 'rejected')))::int as disembunyikan,
  (count(*) filter (where d.mode = 'dry_run' and d.aksi_kebijakan in ('hapus', 'hapus_ban')))::int as dry_run_akan_dihapus,
  (count(*) filter (where d.status = 'menunggu_review'))::int as menunggu_review,
  (count(*) filter (where d.status = 'dipulihkan'))::int as dipulihkan
from public.decisions d
group by d.channel_id, (d.created_at at time zone 'Asia/Jakarta')::date;

-- =====================================================================
-- Aksi dari web: setujui / hapus / hapus_ban / pulihkan / ban
-- =====================================================================
create function public.ajukan_aksi(p_ids uuid[], p_aksi text) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_n integer;
begin
  if v_uid is null then
    raise exception 'Harus masuk terlebih dahulu' using errcode = '42501';
  end if;
  if p_aksi is null or p_aksi not in ('setujui', 'hapus', 'hapus_ban', 'pulihkan', 'ban') then
    raise exception 'Aksi tidak dikenal: %', p_aksi using errcode = '22023';
  end if;
  if coalesce(array_length(p_ids, 1), 0) = 0 then
    return 0;
  end if;
  if array_length(p_ids, 1) > 500 then
    raise exception 'Maksimal 500 item sekaligus' using errcode = '22023';
  end if;

  with milik as (
    select d.id, d.status, coalesce(d.status_yt, 'published') as status_yt
    from public.decisions d
    join public.channels c on c.id = d.channel_id
    where d.id = any (p_ids) and c.owner_id = v_uid
    for update of d
  ),
  boleh as (
    select m.id from milik m
    where (p_aksi = 'setujui' and m.status = 'menunggu_review')
       or (p_aksi = 'hapus' and m.status <> 'antre' and m.status_yt = 'published')
       or (p_aksi in ('hapus_ban', 'ban') and m.status <> 'antre' and m.status_yt <> 'rejected')
       or (p_aksi = 'pulihkan' and m.status <> 'antre' and m.status_yt = 'heldForReview')
  ),
  diubah as (
    update public.decisions d set
      status = case when p_aksi = 'setujui' then 'disetujui' else 'antre' end,
      target_yt = case p_aksi
        when 'setujui' then null
        when 'hapus' then 'heldForReview'
        when 'pulihkan' then 'published'
        else 'rejected' end,
      ban_penulis = p_aksi in ('hapus_ban', 'ban'),
      ditinjau_oleh = v_uid,
      ditinjau_at = now(),
      error = null,
      percobaan = 0,
      coba_lagi_at = null,
      updated_at = now()
    from boleh b
    where d.id = b.id
    returning d.id, d.channel_id
  ),
  dicatat as (
    insert into public.decision_log (decision_id, channel_id, jenis, oleh)
    select id, channel_id, 'diajukan_' || p_aksi, v_uid from diubah
    returning 1
  )
  select count(*) into v_n from dicatat;

  if v_n > 0 and p_aksi <> 'setujui' then
    perform pg_notify('judolguard_aksi', '');
  end if;
  return v_n;
end;
$$;

-- =====================================================================
-- Kuota YouTube: dipakai worker dan server web (service role saja)
-- =====================================================================
-- Pesan unit secara atomik. True bila berhasil (tidak melewati batas efektif prioritas
-- dan hari itu belum ditandai habis). Lihat docs/keputusan/0003.
create function public.pesan_kuota(p_hari date, p_unit integer, p_batas integer, p_batas_efektif integer)
returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.quota_harian (hari_pt, batas) values (p_hari, p_batas)
  on conflict (hari_pt) do update set batas = excluded.batas;
  update public.quota_harian set terpakai = terpakai + p_unit
  where hari_pt = p_hari and habis_at is null and terpakai + p_unit <= p_batas_efektif;
  return found;
end;
$$;

-- YouTube membalas quotaExceeded: tandai hari itu habis untuk semua prioritas.
create function public.tandai_kuota_habis(p_hari date, p_batas integer) returns void
language sql security definer set search_path = '' as $$
  insert into public.quota_harian (hari_pt, batas, terpakai, habis_at) values (p_hari, p_batas, p_batas, now())
  on conflict (hari_pt) do update
    set habis_at = now(), terpakai = greatest(public.quota_harian.terpakai, public.quota_harian.batas);
$$;

-- =====================================================================
-- Retensi data (YouTube API Services Developer Policies III.D dan III.E.4):
-- data API (komentar, penulis, judul video) disimpan maksimal 30 hari; data channel
-- yang izinnya dicabut dihapus paling lambat 30 hari setelah pencabutan (di sini 7 hari).
-- Dijalankan worker sekali sehari. Lihat docs/keputusan/0005.
-- =====================================================================
create function public.bersihkan_data_kedaluwarsa(p_hari integer default 30, p_hari_dicabut integer default 7)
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

  -- Ledger kuota tidak memuat data YouTube; disimpan 90 hari untuk dasbor admin.
  delete from public.quota_ledger where created_at < now() - interval '90 days';
  get diagnostics v_ledger = row_count;
  delete from public.quota_harian where hari_pt < (now() - interval '90 days')::date;

  return jsonb_build_object(
    'channel_dicabut', v_channel, 'pesan', v_pesan, 'thread', v_thread, 'video', v_video,
    'pelanggaran', v_strike, 'log_galat', v_galat, 'ledger_kuota', v_ledger
  );
end;
$$;

-- =====================================================================
-- Hak akses
-- =====================================================================
alter table public.plans enable row level security;
alter table public.profiles enable row level security;
alter table public.channels enable row level security;
alter table public.channel_secrets enable row level security;
alter table public.channel_settings enable row level security;
alter table public.word_rules enable row level security;
alter table public.author_rules enable row level security;
alter table public.videos enable row level security;
alter table public.comment_threads enable row level security;
alter table public.messages enable row level security;
alter table public.decisions enable row level security;
alter table public.decision_log enable row level security;
alter table public.author_strikes enable row level security;
alter table public.quota_harian enable row level security;
alter table public.quota_ledger enable row level security;
alter table public.jev_usage enable row level security;
alter table public.error_log enable row level security;

revoke all on
  public.plans, public.profiles, public.channels, public.channel_secrets, public.channel_settings,
  public.word_rules, public.author_rules, public.videos, public.comment_threads, public.messages,
  public.decisions, public.decision_log, public.author_strikes, public.quota_harian,
  public.quota_ledger, public.jev_usage, public.error_log, public.statistik_harian
from anon, authenticated;

grant all on
  public.plans, public.profiles, public.channels, public.channel_secrets, public.channel_settings,
  public.word_rules, public.author_rules, public.videos, public.comment_threads, public.messages,
  public.decisions, public.decision_log, public.author_strikes, public.quota_harian,
  public.quota_ledger, public.jev_usage, public.error_log, public.statistik_harian
to service_role;

revoke all on function public.ajukan_aksi(uuid[], text) from public, anon;
grant execute on function public.ajukan_aksi(uuid[], text) to authenticated, service_role;
revoke all on function public.tangani_pengguna_baru() from public, anon, authenticated;
revoke all on function public.pesan_kuota(date, integer, integer, integer) from public, anon, authenticated;
revoke all on function public.tandai_kuota_habis(date, integer) from public, anon, authenticated;
grant execute on function public.pesan_kuota(date, integer, integer, integer) to service_role;
grant execute on function public.tandai_kuota_habis(date, integer) to service_role;
revoke all on function public.bersihkan_data_kedaluwarsa(integer, integer) from public, anon, authenticated;
grant execute on function public.bersihkan_data_kedaluwarsa(integer, integer) to service_role;

-- plans: boleh dibaca semua pengguna yang masuk.
grant select on public.plans to authenticated;
create policy plans_baca on public.plans for select to authenticated using (true);

-- profiles: baris sendiri. Hanya kolom nama yang boleh diubah (role/plan tidak).
grant select on public.profiles to authenticated;
grant update (nama) on public.profiles to authenticated;
create policy profiles_baca on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy profiles_ubah on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- channels: baca milik sendiri; hanya penanda onboarding yang boleh diubah dari web.
grant select on public.channels to authenticated;
grant update (onboarding_selesai) on public.channels to authenticated;
create policy channels_baca on public.channels for select to authenticated
  using (owner_id = (select auth.uid()));
create policy channels_ubah on public.channels for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- channel_settings: baca dan ubah milik sendiri (baris dibuat server saat channel dihubungkan).
grant select on public.channel_settings to authenticated;
grant update (aktif, mode, ambang_hapus, ambang_review, ambang_membahas, review_spam_lain,
  pantau_komentar, pantau_live, auto_ban, auto_ban_setelah, pakai_aturan_bawaan, updated_at)
  on public.channel_settings to authenticated;
create policy settings_baca on public.channel_settings for select to authenticated
  using (channel_id in (select id from public.channels where owner_id = (select auth.uid())));
create policy settings_ubah on public.channel_settings for update to authenticated
  using (channel_id in (select id from public.channels where owner_id = (select auth.uid())))
  with check (channel_id in (select id from public.channels where owner_id = (select auth.uid())));

-- word_rules & author_rules: CRUD milik sendiri.
grant select, insert, update, delete on public.word_rules, public.author_rules to authenticated;
create policy word_rules_semua on public.word_rules for all to authenticated
  using (channel_id in (select id from public.channels where owner_id = (select auth.uid())))
  with check (channel_id in (select id from public.channels where owner_id = (select auth.uid())));
create policy author_rules_semua on public.author_rules for all to authenticated
  using (channel_id in (select id from public.channels where owner_id = (select auth.uid())))
  with check (channel_id in (select id from public.channels where owner_id = (select auth.uid())));

-- Data hasil pemantauan: hanya baca, milik sendiri.
grant select on public.videos, public.messages, public.decisions, public.decision_log,
  public.author_strikes, public.statistik_harian to authenticated;
create policy videos_baca on public.videos for select to authenticated
  using (channel_id in (select id from public.channels where owner_id = (select auth.uid())));
create policy messages_baca on public.messages for select to authenticated
  using (channel_id in (select id from public.channels where owner_id = (select auth.uid())));
create policy decisions_baca on public.decisions for select to authenticated
  using (channel_id in (select id from public.channels where owner_id = (select auth.uid())));
create policy decision_log_baca on public.decision_log for select to authenticated
  using (channel_id in (select id from public.channels where owner_id = (select auth.uid())));
create policy author_strikes_baca on public.author_strikes for select to authenticated
  using (channel_id in (select id from public.channels where owner_id = (select auth.uid())));

-- channel_secrets, comment_threads, quota_*, jev_usage, error_log: RLS aktif tanpa policy
-- dan tanpa grant untuk anon/authenticated -> tertutup bagi pengguna.
