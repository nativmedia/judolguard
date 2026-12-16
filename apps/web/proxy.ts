import { NextResponse, type NextRequest } from "next/server";
import { perbaruiSesi } from "@/lib/supabase/proxy";

const HALAMAN_TERLINDUNG = ["/dasbor", "/aksi", "/review", "/cek-video", "/pengaturan", "/onboarding"];

export async function proxy(request: NextRequest) {
  const demo =
    process.env.JUDOLGUARD_DEMO === "1" ||
    (process.env.NODE_ENV !== "production" && !process.env.NEXT_PUBLIC_SUPABASE_URL);
  if (demo) return NextResponse.next();

  const { response, userId } = await perbaruiSesi(request);
  const jalur = request.nextUrl.pathname;

  // Pemeriksaan optimistis. Halaman tetap memeriksa ulang pengguna di server.
  if (!userId && HALAMAN_TERLINDUNG.some((p) => jalur === p || jalur.startsWith(`${p}/`))) {
    const tujuan = request.nextUrl.clone();
    tujuan.pathname = "/masuk";
    tujuan.search = "";
    tujuan.searchParams.set("lanjut", jalur);
    return NextResponse.redirect(tujuan);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)"],
};
