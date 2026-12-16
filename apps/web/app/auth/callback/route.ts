import { NextResponse, type NextRequest } from "next/server";
import { buatSupabaseServer } from "@/lib/supabase/server";
import { jalurAman } from "@/lib/validasi";

/** Callback login Google dari Supabase Auth (PKCE): tukar kode dengan sesi. */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get("code");
  const lanjut = jalurAman(url.searchParams.get("lanjut"));
  const asal = url.origin;

  if (code) {
    const sb = await buatSupabaseServer();
    const flowId = url.searchParams.get("sb_flow_id");
    const { error } = await sb.auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined);
    if (!error) return NextResponse.redirect(`${asal}${lanjut}`);
    console.error("[auth] gagal menukar kode login:", error.message);
  }
  return NextResponse.redirect(`${asal}/masuk?galat=login`);
}
