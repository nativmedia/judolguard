import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import {
  OAuthError,
  PencatatKuota,
  YouTubeError,
  aadChannel,
  bacaKunci,
  buatKlienYouTube,
  enkripsiToken,
  tukarKode,
  type ChannelYT,
} from "@judolguard/youtube";
import { penggunaSaatIni } from "@/lib/auth";
import { COOKIE_CHANNEL } from "@/lib/data";
import { envOAuth, modeDemo } from "@/lib/env";
import { buatSupabaseAdmin } from "@/lib/supabase/admin";
import { COOKIE_STATE_OAUTH, konfigurasiOAuth, penyimpananKuotaSupabase } from "@/lib/youtube-server";

export const dynamic = "force-dynamic";

function samaPersis(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Callback dari Google setelah kreator menyetujui izin YouTube. */
export async function GET(request: NextRequest) {
  const asal = request.nextUrl.origin;
  const q = request.nextUrl.searchParams;

  const gagal = (kode: string) => {
    const res = NextResponse.redirect(`${asal}/onboarding?galat=${encodeURIComponent(kode)}`);
    res.cookies.delete({ name: COOKIE_STATE_OAUTH, path: "/api/youtube" });
    return res;
  };

  if (modeDemo()) return gagal("demo");
  if (q.get("error")) return gagal(q.get("error") === "access_denied" ? "dibatalkan" : "google");

  const code = q.get("code");
  const state = q.get("state");
  const tersimpan = request.cookies.get(COOKIE_STATE_OAUTH)?.value ?? "";
  const [stateCookie, userCookie] = tersimpan.split(".");
  if (!code || !state || !stateCookie || !samaPersis(state, stateCookie)) return gagal("state");

  const pengguna = await penggunaSaatIni();
  if (!pengguna || pengguna.id !== userCookie) return gagal("sesi");

  const env = envOAuth();
  let token;
  try {
    token = await tukarKode(konfigurasiOAuth(), code);
  } catch (e) {
    if (e instanceof OAuthError && e.kode === "no_refresh_token") return gagal("tanpa_refresh");
    if (e instanceof OAuthError && e.kode === "scope_ditolak") return gagal("izin_kurang");
    console.error("[youtube] gagal menukar kode:", e instanceof Error ? e.message : "tidak diketahui");
    return gagal("token");
  }

  const admin = buatSupabaseAdmin();
  const kuota = new PencatatKuota({ penyimpanan: penyimpananKuotaSupabase(admin), batasHarian: env.YT_KUOTA_HARIAN });
  const yt = buatKlienYouTube({ aksesToken: async () => token.accessToken, kuota, maksUlang: 1 });

  let ch: ChannelYT | null;
  try {
    ch = await yt.channelSaya();
  } catch (e) {
    console.error("[youtube] channels.list gagal:", e instanceof Error ? e.message : "tidak diketahui");
    if (e instanceof YouTubeError && e.kategori === "kuota_habis") return gagal("kuota");
    if (e instanceof YouTubeError && e.kategori === "api_nonaktif") return gagal("api_nonaktif");
    if (e instanceof YouTubeError && (e.kategori === "channel_bermasalah" || e.kategori === "tanpa_izin")) {
      return gagal("channel");
    }
    return gagal("youtube");
  }
  if (!ch) return gagal("tanpa_channel");

  // Satu channel YouTube hanya boleh dimiliki satu akun JudolGuard.
  const { data: ada, error: galatCari } = await admin
    .from("channels")
    .select("id, owner_id, onboarding_selesai")
    .eq("yt_channel_id", ch.ytChannelId)
    .maybeSingle();
  if (galatCari) return gagal("simpan");
  if (ada && ada.owner_id !== pengguna.id) return gagal("milik_lain");

  let channelId: string;
  let onboardingSelesai = false;
  let baru = false;
  if (ada) {
    channelId = ada.id as string;
    onboardingSelesai = ada.onboarding_selesai as boolean;
    const { error } = await admin
      .from("channels")
      .update({
        judul: ch.judul,
        handle: ch.handle,
        thumbnail_url: ch.thumbnailUrl,
        status: "active",
        status_pesan: null,
        status_berubah_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", channelId);
    if (error) return gagal("simpan");
  } else {
    const { data, error } = await admin
      .from("channels")
      .insert({
        owner_id: pengguna.id,
        yt_channel_id: ch.ytChannelId,
        judul: ch.judul,
        handle: ch.handle,
        thumbnail_url: ch.thumbnailUrl,
      })
      .select("id")
      .single();
    if (error || !data) {
      console.error("[youtube] gagal menyimpan channel:", error?.message);
      return gagal("simpan");
    }
    channelId = data.id as string;
    baru = true;
  }

  const { error: galatSetelan } = await admin
    .from("channel_settings")
    .upsert({ channel_id: channelId }, { onConflict: "channel_id", ignoreDuplicates: true });

  // Refresh token dienkripsi (AES-256-GCM, AAD = id channel) sebelum disimpan.
  const terenkripsi = enkripsiToken(token.refreshToken, bacaKunci(env.TOKEN_ENC_KEY), aadChannel(channelId));
  const { error: galatRahasia } = await admin.from("channel_secrets").upsert(
    { channel_id: channelId, refresh_token_enc: terenkripsi, scopes: token.scopes, updated_at: new Date().toISOString() },
    { onConflict: "channel_id" },
  );
  if (galatSetelan || galatRahasia) {
    console.error("[youtube] gagal menyimpan pengaturan/rahasia channel");
    if (baru) await admin.from("channels").delete().eq("id", channelId);
    return gagal("simpan");
  }

  const res = NextResponse.redirect(`${asal}${onboardingSelesai ? "/dasbor?terhubung=1" : "/onboarding"}`);
  res.cookies.delete({ name: COOKIE_STATE_OAUTH, path: "/api/youtube" });
  res.cookies.set(COOKIE_CHANNEL, channelId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  res.headers.set("Cache-Control", "no-store");
  return res;
}
