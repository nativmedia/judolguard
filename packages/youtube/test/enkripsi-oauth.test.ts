import { randomBytes } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import {
  aadChannel,
  bacaKunci,
  buatUrlOtorisasi,
  cabutToken,
  dekripsiToken,
  enkripsiToken,
  OAuthError,
  SCOPE_YOUTUBE,
  segarkanToken,
  tukarKode,
} from "../src/index.js";

const kunci = randomBytes(32);
const RAHASIA = "1//refresh-token-rahasia-xyz";

describe("enkripsi refresh token", () => {
  it("bolak-balik dengan kunci dan AAD yang sama", () => {
    const e = enkripsiToken(RAHASIA, kunci, aadChannel("ch-1"));
    expect(e.startsWith("v1:")).toBe(true);
    expect(e).not.toContain(RAHASIA);
    expect(dekripsiToken(e, kunci, aadChannel("ch-1"))).toBe(RAHASIA);
  });

  it("IV acak: dua enkripsi menghasilkan teks berbeda", () => {
    expect(enkripsiToken(RAHASIA, kunci, "a")).not.toBe(enkripsiToken(RAHASIA, kunci, "a"));
  });

  it("gagal bila AAD (channel) berbeda, kunci salah, atau data diubah", () => {
    const e = enkripsiToken(RAHASIA, kunci, aadChannel("ch-1"));
    expect(() => dekripsiToken(e, kunci, aadChannel("ch-2"))).toThrow(/Gagal mendekripsi/);
    expect(() => dekripsiToken(e, randomBytes(32), aadChannel("ch-1"))).toThrow(/Gagal mendekripsi/);
    const [v, iv, tag, isi] = e.split(":");
    const diubah = [v, iv, tag, isi!.slice(0, -2) + (isi!.endsWith("A") ? "BB" : "AA")].join(":");
    expect(() => dekripsiToken(diubah, kunci, aadChannel("ch-1"))).toThrow(/Gagal mendekripsi/);
    expect(() => dekripsiToken("v0:a:b:c", kunci, "x")).toThrow(/Format/);
  });

  it("bacaKunci memvalidasi panjang 32 byte", () => {
    expect(bacaKunci(kunci.toString("base64")).equals(kunci)).toBe(true);
    expect(() => bacaKunci(undefined)).toThrow(/belum diisi/);
    expect(() => bacaKunci(randomBytes(16).toString("base64"))).toThrow(/32 byte/);
  });
});

function jsonRes(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const konf = { clientId: "cid.apps.googleusercontent.com", clientSecret: "rahasia-klien", redirectUri: "https://app.contoh/api/youtube/callback" };

describe("OAuth Google", () => {
  it("URL otorisasi meminta akses offline, consent, dan scope force-ssl", () => {
    const u = new URL(buatUrlOtorisasi(konf, "state-acak"));
    expect(u.origin + u.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(u.searchParams.get("access_type")).toBe("offline");
    expect(u.searchParams.get("prompt")).toBe("select_account consent");
    expect(u.searchParams.get("scope")).toBe(SCOPE_YOUTUBE);
    expect(u.searchParams.get("response_type")).toBe("code");
    expect(u.searchParams.get("state")).toBe("state-acak");
    expect(u.searchParams.get("redirect_uri")).toBe(konf.redirectUri);
    expect(u.toString()).not.toContain(konf.clientSecret);
  });

  it("tukarKode mengirim form dan memeriksa scope", async () => {
    const f = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) =>
      jsonRes(200, { access_token: "akses", expires_in: 3599, refresh_token: RAHASIA, scope: SCOPE_YOUTUBE, token_type: "Bearer" }),
    );
    const h = await tukarKode(konf, "kode-123", f as unknown as typeof fetch);
    expect(h.refreshToken).toBe(RAHASIA);
    expect(h.scopes).toContain(SCOPE_YOUTUBE);
    const [url, init] = f.mock.calls[0]!;
    expect(String(url)).toBe("https://oauth2.googleapis.com/token");
    const body = new URLSearchParams(String(init!.body));
    expect(body.get("grant_type")).toBe("authorization_code");
    expect(body.get("code")).toBe("kode-123");
  });

  it("tukarKode menolak bila izin YouTube tidak dicentang atau refresh token tidak ada", async () => {
    const tanpaScope = vi.fn(async () =>
      jsonRes(200, { access_token: "a", expires_in: 3599, refresh_token: RAHASIA, scope: "openid", token_type: "Bearer" }),
    );
    await expect(tukarKode(konf, "k", tanpaScope as unknown as typeof fetch)).rejects.toMatchObject({ kode: "scope_ditolak" });
    const tanpaRefresh = vi.fn(async () => jsonRes(200, { access_token: "a", expires_in: 3599, scope: SCOPE_YOUTUBE, token_type: "Bearer" }));
    await expect(tukarKode(konf, "k", tanpaRefresh as unknown as typeof fetch)).rejects.toMatchObject({ kode: "no_refresh_token" });
  });

  it("invalid_grant saat refresh berarti token dicabut, tanpa membocorkan token", async () => {
    const f = vi.fn(async () => jsonRes(400, { error: "invalid_grant", error_description: "Token has been expired or revoked." }));
    const e = await segarkanToken(konf, RAHASIA, f as unknown as typeof fetch).catch((x) => x);
    expect(e).toBeInstanceOf(OAuthError);
    expect(e.tokenDicabut).toBe(true);
    expect(String(e.message)).not.toContain(RAHASIA);
  });

  it("cabutToken tidak melempar bila Google menolak", async () => {
    const f = vi.fn(async () => jsonRes(400, { error: "invalid_token" }));
    expect(await cabutToken(RAHASIA, f as unknown as typeof fetch)).toBe(false);
    const ok = vi.fn(async () => new Response("", { status: 200 }));
    expect(await cabutToken(RAHASIA, ok as unknown as typeof fetch)).toBe(true);
  });
});
