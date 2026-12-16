import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

/**
 * Menyegarkan sesi Supabase sekali per navigasi dan menulis cookie baru ke respons.
 * Mengembalikan respons + id pengguna (bila sesi valid).
 */
export async function perbaruiSesi(request: NextRequest): Promise<{ response: NextResponse; userId: string | null }> {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const kunci = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !kunci) return { response, userId: null };

  const supabase = createServerClient(url, kunci, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(daftar, headers) {
        for (const { name, value } of daftar) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of daftar) response.cookies.set(name, value, options);
        for (const [k, v] of Object.entries(headers ?? {})) response.headers.set(k, v);
      },
    },
  });

  // getClaims memverifikasi JWT (bukan sekadar membaca cookie).
  const { data } = await supabase.auth.getClaims();
  const sub = data?.claims?.sub;
  return { response, userId: typeof sub === "string" ? sub : null };
}
