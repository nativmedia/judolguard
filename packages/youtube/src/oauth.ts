/**
 * OAuth 2.0 Google untuk aplikasi server (web server flow).
 * Sumber: https://developers.google.com/identity/protocols/oauth2/web-server (dicek 16 Des 2026)
 *
 * - access_type=offline agar mendapat refresh token.
 * - prompt="select_account consent": kreator memilih akun/Brand Account pemilik channel,
 *   dan consent selalu ditampilkan sehingga refresh token selalu dikirim ulang.
 * - Refresh token bisa dicabut kreator kapan saja; saat itu endpoint token membalas
 *   invalid_grant dan channel harus dihubungkan ulang.
 */
import { z } from "zod";

export const SCOPE_YOUTUBE = "https://www.googleapis.com/auth/youtube.force-ssl";
export const URL_OTORISASI = "https://accounts.google.com/o/oauth2/v2/auth";
export const URL_TOKEN = "https://oauth2.googleapis.com/token";
export const URL_CABUT = "https://oauth2.googleapis.com/revoke";

export interface KonfigurasiOAuth {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export class OAuthError extends Error {
  readonly name = "OAuthError";
  constructor(
    message: string,
    /** Kode error OAuth, mis. invalid_grant. */
    readonly kode: string | null,
    readonly status: number | null,
  ) {
    super(message);
  }
  /** Refresh token dicabut/kedaluwarsa: channel perlu dihubungkan ulang. */
  get tokenDicabut(): boolean {
    return this.kode === "invalid_grant";
  }
}

export function buatUrlOtorisasi(k: Pick<KonfigurasiOAuth, "clientId" | "redirectUri">, state: string): string {
  const u = new URL(URL_OTORISASI);
  u.searchParams.set("client_id", k.clientId);
  u.searchParams.set("redirect_uri", k.redirectUri);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("scope", SCOPE_YOUTUBE);
  u.searchParams.set("access_type", "offline");
  u.searchParams.set("prompt", "select_account consent");
  u.searchParams.set("include_granted_scopes", "true");
  u.searchParams.set("state", state);
  return u.toString();
}

const ResponsToken = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().int().positive(),
  refresh_token: z.string().min(1).optional(),
  scope: z.string().default(""),
  token_type: z.string(),
});
export type ResponsToken = z.infer<typeof ResponsToken>;

const ResponsErrorOAuth = z.object({ error: z.string(), error_description: z.string().optional() });

async function postForm(url: string, data: Record<string, string>, f: typeof fetch): Promise<unknown> {
  let res: Response;
  try {
    res = await f(url, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(data).toString(),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (e) {
    throw new OAuthError(`Gagal menghubungi Google: ${(e as Error).name}`, null, null);
  }
  const teks = await res.text();
  let json: unknown = null;
  try {
    json = teks ? JSON.parse(teks) : null;
  } catch {
    json = null;
  }
  if (!res.ok) {
    const err = ResponsErrorOAuth.safeParse(json);
    const kode = err.success ? err.data.error : null;
    // error_description dari Google tidak berisi token, aman dicatat.
    const desk = err.success && err.data.error_description ? `: ${err.data.error_description}` : "";
    throw new OAuthError(`OAuth gagal (HTTP ${res.status}) ${kode ?? ""}${desk}`.trim(), kode, res.status);
  }
  return json;
}

export interface HasilTukarKode {
  accessToken: string;
  refreshToken: string;
  kedaluwarsaPada: Date;
  scopes: string[];
}

/** Tukar authorization code dengan access + refresh token. */
export async function tukarKode(k: KonfigurasiOAuth, code: string, f: typeof fetch = fetch): Promise<HasilTukarKode> {
  const json = await postForm(
    URL_TOKEN,
    { code, client_id: k.clientId, client_secret: k.clientSecret, redirect_uri: k.redirectUri, grant_type: "authorization_code" },
    f,
  );
  const r = ResponsToken.safeParse(json);
  if (!r.success) throw new OAuthError("Respons token Google tidak sesuai format", null, null);
  if (!r.data.refresh_token) {
    throw new OAuthError("Google tidak mengirim refresh token. Coba hubungkan ulang dan setujui semua izin.", "no_refresh_token", null);
  }
  const scopes = r.data.scope.split(" ").filter(Boolean);
  if (!scopes.includes(SCOPE_YOUTUBE)) {
    throw new OAuthError(
      "Izin mengelola YouTube tidak dicentang. Hubungkan ulang dan centang izin YouTube.",
      "scope_ditolak",
      null,
    );
  }
  return {
    accessToken: r.data.access_token,
    refreshToken: r.data.refresh_token,
    kedaluwarsaPada: new Date(Date.now() + r.data.expires_in * 1000),
    scopes,
  };
}

export interface HasilSegarkan {
  accessToken: string;
  kedaluwarsaPada: Date;
}

/** Minta access token baru dari refresh token. invalid_grant -> OAuthError.tokenDicabut. */
export async function segarkanToken(
  k: Pick<KonfigurasiOAuth, "clientId" | "clientSecret">,
  refreshToken: string,
  f: typeof fetch = fetch,
): Promise<HasilSegarkan> {
  const json = await postForm(
    URL_TOKEN,
    { client_id: k.clientId, client_secret: k.clientSecret, refresh_token: refreshToken, grant_type: "refresh_token" },
    f,
  );
  const r = ResponsToken.safeParse(json);
  if (!r.success) throw new OAuthError("Respons token Google tidak sesuai format", null, null);
  return { accessToken: r.data.access_token, kedaluwarsaPada: new Date(Date.now() + r.data.expires_in * 1000) };
}

/** Cabut token di Google (dipakai saat kreator memutus channel). Gagal dicabut tidak fatal. */
export async function cabutToken(token: string, f: typeof fetch = fetch): Promise<boolean> {
  try {
    await postForm(URL_CABUT, { token }, f);
    return true;
  } catch {
    return false;
  }
}
