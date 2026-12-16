import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { buatUrlOtorisasi } from "@judolguard/youtube";
import { penggunaSaatIni } from "@/lib/auth";
import { modeDemo } from "@/lib/env";
import { COOKIE_STATE_OAUTH, konfigurasiOAuth } from "@/lib/youtube-server";

/**
 * Mulai menghubungkan channel YouTube: arahkan ke layar izin Google.
 * Terpisah dari login (lihat docs/keputusan/0002). `state` acak disimpan di cookie httpOnly
 * bersama id pengguna, lalu dicocokkan di callback.
 */
export async function GET(request: NextRequest) {
  const asal = request.nextUrl.origin;
  if (modeDemo()) return NextResponse.redirect(`${asal}/onboarding?galat=demo`);

  const pengguna = await penggunaSaatIni();
  if (!pengguna) return NextResponse.redirect(`${asal}/masuk?lanjut=/onboarding`);

  const state = randomBytes(32).toString("base64url");
  const res = NextResponse.redirect(buatUrlOtorisasi(konfigurasiOAuth(), state));
  res.cookies.set(COOKIE_STATE_OAUTH, `${state}.${pengguna.id}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/youtube",
    maxAge: 600,
  });
  res.headers.set("Cache-Control", "no-store");
  return res;
}
