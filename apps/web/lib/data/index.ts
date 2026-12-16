import "server-only";
import { cookies } from "next/headers";
import { modeDemo } from "@/lib/env";
import { buatSupabaseServer } from "@/lib/supabase/server";
import { sumberDemo } from "./demo";
import { sumberSupabase } from "./supabase";
import type { ChannelRingkas, SumberData } from "./tipe";

export type * from "./tipe";

export const COOKIE_CHANNEL = "jg_channel";

export async function sumberData(): Promise<SumberData> {
  if (modeDemo()) return sumberDemo();
  return sumberSupabase(await buatSupabaseServer());
}

/** Channel yang sedang dipilih (cookie), atau channel pertama. */
export async function pilihChannelAktif(daftar: ChannelRingkas[]): Promise<ChannelRingkas | null> {
  if (daftar.length === 0) return null;
  const id = (await cookies()).get(COOKIE_CHANNEL)?.value;
  return daftar.find((c) => c.id === id) ?? daftar[0]!;
}
