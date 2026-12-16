/**
 * Penyedia access token per channel: dekripsi refresh token, minta access token baru ke
 * Google, simpan di memori sampai hampir kedaluwarsa. Bila Google membalas invalid_grant
 * (izin dicabut / token kedaluwarsa), channel ditandai "revoked" agar kreator menghubungkan ulang.
 */
import { aadChannel, dekripsiToken, OAuthError, segarkanToken, type KonfigurasiOAuth } from "@judolguard/youtube";
import type { Repo } from "./repo.js";

export class ChannelPerluDihubungkanUlang extends Error {
  readonly name = "ChannelPerluDihubungkanUlang";
}

export const PESAN_REVOKED = "Izin YouTube dicabut atau kedaluwarsa. Hubungkan ulang channel di halaman Pengaturan.";

export class PenyediaToken {
  private readonly cache = new Map<string, { token: string; habis: number }>();

  constructor(
    private readonly repo: Repo,
    private readonly oauth: Pick<KonfigurasiOAuth, "clientId" | "clientSecret">,
    private readonly kunci: Buffer,
    private readonly f: typeof fetch = fetch,
  ) {}

  async untuk(channelId: string, paksaBaru = false): Promise<string> {
    const c = this.cache.get(channelId);
    if (!paksaBaru && c && c.habis > Date.now() + 60_000) return c.token;

    const tersimpan = await this.repo.ambilRahasia(channelId);
    if (!tersimpan) {
      await this.repo.setStatusChannel(channelId, "revoked", PESAN_REVOKED);
      throw new ChannelPerluDihubungkanUlang("Refresh token tidak ada");
    }
    const refresh = dekripsiToken(tersimpan, this.kunci, aadChannel(channelId));
    try {
      const r = await segarkanToken(this.oauth, refresh, this.f);
      this.cache.set(channelId, { token: r.accessToken, habis: r.kedaluwarsaPada.getTime() });
      return r.accessToken;
    } catch (e) {
      if (e instanceof OAuthError && e.tokenDicabut) {
        this.cache.delete(channelId);
        await this.repo.setStatusChannel(channelId, "revoked", PESAN_REVOKED);
        throw new ChannelPerluDihubungkanUlang(e.message);
      }
      throw e;
    }
  }

  lupakan(channelId: string): void {
    this.cache.delete(channelId);
  }
}
