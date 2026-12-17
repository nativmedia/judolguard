import { describe, expect, it, vi } from "vitest";
import { adaGagal, alamatPenting, cekFormat, cekOnline, formatLaporan, peranJwt, pesanGalatDatabase, type DepsCekOnline, type HasilCek } from "../src/cek-env.js";
import { bacaEnv, lengkapiDatabaseUrl, masalahDatabaseUrl } from "../src/env.js";

// Nilai rahasia palsu yang mudah dikenali: tidak boleh muncul di laporan mana pun.
const SANDI_DB = "Sandi#Rahasia/123?";
const RAHASIA = {
  servis: "sb_secret_RAHASIA_SERVIS_123",
  anon: "sb_publishable_PUBLIK_456",
  clientSecret: "GOCSPX-RAHASIA_GOOGLE_789",
  opencode: "oc-RAHASIA_JEV_000",
  tokenKey: Buffer.alloc(32, 7).toString("base64"),
};

function jwt(role: string): string {
  const b = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b({ alg: "HS256", typ: "JWT" })}.${b({ role, iss: "supabase" })}.tanda-tangan`;
}

const URL_POOLER = "postgresql://postgres.abcdefgh:[YOUR-PASSWORD]@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres";

function envLengkap(ubah: Record<string, string | undefined> = {}): Record<string, string | undefined> {
  return {
    NEXT_PUBLIC_SUPABASE_URL: "https://abcdefgh.supabase.co",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: RAHASIA.anon,
    SUPABASE_SERVICE_ROLE_KEY: RAHASIA.servis,
    DATABASE_URL: URL_POOLER,
    SUPABASE_DB_PASSWORD: SANDI_DB,
    GOOGLE_CLIENT_ID: "1234-abc.apps.googleusercontent.com",
    GOOGLE_CLIENT_SECRET: RAHASIA.clientSecret,
    TOKEN_ENC_KEY: RAHASIA.tokenKey,
    OPENCODE_API_KEY: RAHASIA.opencode,
    APP_URL: "http://localhost:3000",
    JUDOLGUARD_DEMO: "",
    KONTAK_EMAIL: "kontak@contoh.id",
    ...ubah,
  };
}

const status = (hasil: HasilCek[], nama: string) => hasil.find((h) => h.nama === nama)?.status;

describe("env worker: DATABASE_URL", () => {
  it("mengganti [YOUR-PASSWORD] dengan sandi yang di-encode", () => {
    const url = lengkapiDatabaseUrl(URL_POOLER, SANDI_DB);
    expect(url).not.toContain("[YOUR-PASSWORD]");
    expect(new URL(url).password).toBe(encodeURIComponent(SANDI_DB));
    expect(decodeURIComponent(new URL(url).password)).toBe(SANDI_DB);
  });

  it("mengenali penanda baru [YOUR-DATABASE-PASSWORD] dari dashboard Supabase", () => {
    const baru = URL_POOLER.replace("[YOUR-PASSWORD]", "[YOUR-DATABASE-PASSWORD]");
    expect(masalahDatabaseUrl(baru)).toMatch(/SUPABASE_DB_PASSWORD/);
    const url = lengkapiDatabaseUrl(baru, SANDI_DB);
    expect(decodeURIComponent(new URL(url).password)).toBe(SANDI_DB);
    expect(masalahDatabaseUrl(url)).toBeNull();
  });

  it("membiarkan URL yang sudah berisi sandi", () => {
    const url = "postgresql://u:p@h:5432/db";
    expect(lengkapiDatabaseUrl(url, "lain")).toBe(url);
  });

  it("menolak placeholder tanpa sandi, pooler transaction, dan bukan postgres", () => {
    expect(masalahDatabaseUrl(URL_POOLER)).toMatch(/SUPABASE_DB_PASSWORD/);
    expect(masalahDatabaseUrl("postgresql://u:p@h.pooler.supabase.com:6543/postgres")).toMatch(/Session pooler/);
    expect(masalahDatabaseUrl("https://contoh.id")).toMatch(/postgresql/);
    expect(masalahDatabaseUrl("bukan url")).toMatch(/bukan connection string/);
    expect(masalahDatabaseUrl("postgresql://u:p@h:5432/db")).toBeNull();
  });

  it("bacaEnv melengkapi URL dan galatnya tidak memuat nilai", () => {
    const env = bacaEnv(envLengkap() as NodeJS.ProcessEnv);
    expect(decodeURIComponent(new URL(env.DATABASE_URL).password)).toBe(SANDI_DB);

    let pesan = "";
    try {
      bacaEnv(envLengkap({ SUPABASE_DB_PASSWORD: "" }) as NodeJS.ProcessEnv);
    } catch (e) {
      pesan = (e as Error).message;
    }
    expect(pesan).toMatch(/DATABASE_URL/);
    expect(pesan).not.toContain("pooler.supabase.com");
  });
});

describe("cekFormat", () => {
  it("lulus untuk konfigurasi lengkap", () => {
    const hasil = cekFormat(envLengkap());
    expect(adaGagal(hasil)).toBe(false);
    expect(hasil.every((h) => h.status === "ok")).toBe(true);
  });

  it("menandai variabel kosong", () => {
    const hasil = cekFormat({});
    for (const n of [
      "NEXT_PUBLIC_SUPABASE_URL",
      "NEXT_PUBLIC_SUPABASE_ANON_KEY",
      "SUPABASE_SERVICE_ROLE_KEY",
      "DATABASE_URL",
      "GOOGLE_CLIENT_ID",
      "GOOGLE_CLIENT_SECRET",
      "TOKEN_ENC_KEY",
      "OPENCODE_API_KEY",
      "APP_URL",
    ])
      expect(status(hasil, n), n).toBe("gagal");
    expect(status(hasil, "KONTAK_EMAIL")).toBe("peringatan");
  });

  it("menangkap kunci Supabase yang tertukar", () => {
    expect(status(cekFormat(envLengkap({ SUPABASE_SERVICE_ROLE_KEY: RAHASIA.anon })), "SUPABASE_SERVICE_ROLE_KEY")).toBe("gagal");
    expect(status(cekFormat(envLengkap({ SUPABASE_SERVICE_ROLE_KEY: jwt("anon") })), "SUPABASE_SERVICE_ROLE_KEY")).toBe("gagal");
    expect(status(cekFormat(envLengkap({ SUPABASE_SERVICE_ROLE_KEY: jwt("service_role") })), "SUPABASE_SERVICE_ROLE_KEY")).toBe("ok");
    expect(status(cekFormat(envLengkap({ NEXT_PUBLIC_SUPABASE_ANON_KEY: RAHASIA.servis })), "NEXT_PUBLIC_SUPABASE_ANON_KEY")).toBe("gagal");
    expect(peranJwt(jwt("anon"))).toBe("anon");
    expect(peranJwt("sb_secret_x")).toBeNull();
  });

  it("menangkap mode demo, Client ID salah, kunci enkripsi pendek, dan port 6543", () => {
    expect(status(cekFormat(envLengkap({ JUDOLGUARD_DEMO: "1" })), "JUDOLGUARD_DEMO")).toBe("gagal");
    expect(status(cekFormat(envLengkap({ GOOGLE_CLIENT_ID: "1234-abc" })), "GOOGLE_CLIENT_ID")).toBe("gagal");
    expect(status(cekFormat(envLengkap({ GOOGLE_CLIENT_SECRET: "abc" })), "GOOGLE_CLIENT_SECRET")).toBe("peringatan");
    expect(status(cekFormat(envLengkap({ TOKEN_ENC_KEY: "pendek" })), "TOKEN_ENC_KEY")).toBe("gagal");
    expect(status(cekFormat(envLengkap({ DATABASE_URL: URL_POOLER.replace(":5432", ":6543") })), "DATABASE_URL")).toBe("gagal");
    expect(status(cekFormat(envLengkap({ SUPABASE_DB_PASSWORD: "" })), "DATABASE_URL")).toBe("gagal");
    expect(
      status(cekFormat(envLengkap({ DATABASE_URL: "postgresql://postgres:x@db.abcdefgh.supabase.co:5432/postgres" })), "DATABASE_URL"),
    ).toBe("peringatan");
  });
});

// --- Tahap online dengan server tiruan --------------------------------------------

interface Skenario {
  supabaseRest?: number;
  googleAktif?: boolean;
  /** Jawaban Supabase saat login Google dimulai. */
  googleMulai?: "ok" | "tanpa_secret" | "client_lain";
  googleGalat?: string;
  jevStatus?: number;
  dbGalat?: unknown;
  dbAdaSkema?: boolean;
}

function jawabanJev(body: string) {
  const req = JSON.parse(body) as { model: string; questions: Record<string, { type: string; criteria?: unknown }> };
  const answers: Record<string, unknown> = {};
  for (const [id, q] of Object.entries(req.questions)) {
    if (q.type === "noul") answers[id] = { type: "noul", noul: 0.02 };
    else if (q.type === "choice") {
      const pilihan = Object.keys(q.criteria as Record<string, unknown>)[0]!;
      answers[id] = { type: "choice", choice: pilihan, confidence: 0.9, probabilities: { [pilihan]: 0.9 } };
    } else answers[id] = { type: "score", score: 0, confidence: 0.9, legend: {}, probabilities: { "0": 0.9 } };
  }
  return { model: req.model, answers, usage: { input_tokens: 10, output_tokens: 1 } };
}

const json = (status: number, isi: unknown) =>
  new Response(JSON.stringify(isi), { status, headers: { "Content-Type": "application/json" } });

function depsTiruan(s: Skenario = {}): DepsCekOnline & { panggilan: string[] } {
  const panggilan: string[] = [];
  const fetchTiruan = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    panggilan.push(url);
    if (url.includes("/rest/v1/plans")) {
      const st = s.supabaseRest ?? 200;
      // Server yang menggemakan kunci di pesan galat: laporan tetap tidak boleh memuatnya.
      return st === 200 ? json(200, [{ id: "gratis" }]) : json(st, { message: `Invalid API key ${RAHASIA.servis}` });
    }
    if (url.endsWith("/auth/v1/settings")) return json(200, { external: { google: s.googleAktif ?? true, email: true } });
    if (url.includes("/auth/v1/authorize?provider=google")) {
      expect(init?.redirect).toBe("manual");
      const mulai = s.googleMulai ?? "ok";
      if (mulai === "tanpa_secret")
        return json(400, { code: 400, error_code: "validation_failed", msg: "Unsupported provider: missing OAuth secret" });
      const id = mulai === "client_lain" ? "9999-lain.apps.googleusercontent.com" : "1234-abc.apps.googleusercontent.com";
      return new Response(null, {
        status: 302,
        headers: { Location: `https://accounts.google.com/o/oauth2/auth?client_id=${id}&response_type=code&scope=email+profile` },
      });
    }
    if (url.startsWith("https://oauth2.googleapis.com/token")) {
      const galat = s.googleGalat ?? "invalid_grant";
      return json(galat === "invalid_grant" ? 400 : 401, { error: galat, error_description: `secret ${RAHASIA.clientSecret}` });
    }
    if (url.includes("opencode.ai")) {
      const st = s.jevStatus ?? 200;
      return st === 200 ? json(200, jawabanJev(String(init?.body))) : json(st, { error: `bad key ${RAHASIA.opencode}` });
    }
    throw new Error(`URL tak terduga: ${url}`);
  });
  return {
    panggilan,
    fetch: fetchTiruan as unknown as typeof fetch,
    cekDatabase: async (url) => {
      if (s.dbGalat) throw s.dbGalat;
      expect(decodeURIComponent(new URL(url).password)).toBe(SANDI_DB);
      return { adaSkema: s.dbAdaSkema ?? true };
    },
  };
}

async function jalankan(env: Record<string, string | undefined>, s: Skenario = {}) {
  const format = cekFormat(env);
  const online = await cekOnline(env, format, depsTiruan(s));
  const laporan = formatLaporan(
    [
      { judul: "1", hasil: format },
      { judul: "2", hasil: online },
    ],
    alamatPenting(env),
  );
  return { online, laporan };
}

describe("cekOnline", () => {
  it("semua lulus", async () => {
    const { online, laporan } = await jalankan(envLengkap());
    expect(online.map((h) => h.status)).toEqual(["ok", "ok", "ok", "ok", "ok"]);
    expect(laporan).toMatch(/Siap untuk mode sungguhan/);
    expect(laporan).toContain("https://abcdefgh.supabase.co/auth/v1/callback");
    expect(laporan).toContain("http://localhost:3000/api/youtube/callback");
    expect(laporan).toContain("http://localhost:3000/**");
  });

  it("mengirim secret key baru hanya lewat header apikey", async () => {
    const deps = depsTiruan();
    await cekOnline(envLengkap(), cekFormat(envLengkap()), deps);
    const panggil = (deps.fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.find((c) => String(c[0]).includes("/rest/v1/"));
    const headers = (panggil?.[1] as RequestInit).headers as Record<string, string>;
    expect(headers.apikey).toBe(RAHASIA.servis);
    expect(headers.Authorization).toBeUndefined();
  });

  it("memberi petunjuk untuk setiap kegagalan", async () => {
    const { online } = await jalankan(envLengkap(), {
      supabaseRest: 401,
      googleAktif: false,
      googleGalat: "invalid_client",
      jevStatus: 401,
      dbGalat: Object.assign(new Error("password authentication failed for user postgres"), { code: "28P01" }),
    });
    expect(online.map((h) => h.status)).toEqual(["gagal", "gagal", "gagal", "gagal", "gagal"]);
    expect(online[0]!.pesan).toMatch(/kata sandi database salah/);
    expect(online[1]!.pesan).toMatch(/Secret key/);
    expect(online[2]!.pesan).toMatch(/Sign In \/ Providers/);
    expect(online[3]!.pesan).toMatch(/Client ID atau Client secret salah/);
    expect(online[4]!.pesan).toMatch(/OPENCODE_API_KEY ditolak/);
  });

  it("login Google aktif tetapi Client Secret belum diisi di Supabase", async () => {
    const { online } = await jalankan(envLengkap(), { googleMulai: "tanpa_secret" });
    expect(online[2]).toMatchObject({ status: "gagal", pesan: expect.stringMatching(/Client Secret belum diisi di Supabase/) });
  });

  it("Client ID di Supabase berbeda dengan GOOGLE_CLIENT_ID", async () => {
    const { online } = await jalankan(envLengkap(), { googleMulai: "client_lain" });
    expect(online[2]).toMatchObject({ status: "gagal", pesan: expect.stringMatching(/berbeda dengan GOOGLE_CLIENT_ID/) });
  });

  it("skema belum terpasang", async () => {
    const { online } = await jalankan(envLengkap(), { dbAdaSkema: false });
    expect(online[0]).toMatchObject({ status: "gagal", pesan: expect.stringMatching(/skema belum dipasang/) });
  });

  it("melewati cek online yang variabelnya belum benar", async () => {
    const env = envLengkap({ GOOGLE_CLIENT_ID: "", OPENCODE_API_KEY: "", DATABASE_URL: "" });
    const deps = depsTiruan();
    const online = await cekOnline(env, cekFormat(env), deps);
    expect(status(online, "Client ID & secret Google")).toBe("lewati");
    expect(status(online, "Jev (OpenCode Go)")).toBe("lewati");
    expect(status(online, "Database Supabase")).toBe("lewati");
    expect(deps.panggilan.some((u) => u.includes("googleapis") || u.includes("opencode"))).toBe(false);
  });

  it("laporan tidak pernah memuat nilai rahasia, juga saat server menggemakannya", async () => {
    const dbGalat = Object.assign(new Error(`connect failed ${URL_POOLER.replace("[YOUR-PASSWORD]", SANDI_DB)}`), { code: "ENOTFOUND" });
    for (const s of [{}, { supabaseRest: 401, googleGalat: "invalid_client", jevStatus: 401, dbGalat }] as Skenario[]) {
      const { laporan } = await jalankan(envLengkap(), s);
      for (const nilai of [...Object.values(RAHASIA), SANDI_DB, encodeURIComponent(SANDI_DB), "postgres.abcdefgh"])
        expect(laporan, nilai).not.toContain(nilai);
    }
  });
});

describe("pesanGalatDatabase", () => {
  it("menerjemahkan galat umum tanpa menyalin pesannya", () => {
    expect(pesanGalatDatabase({ code: "ENOTFOUND", message: "getaddrinfo ENOTFOUND db.x.supabase.co" })).toMatch(/Session pooler/);
    expect(pesanGalatDatabase({ code: "XX000", message: "Tenant or user not found" })).toMatch(/salin ulang URI/);
    expect(pesanGalatDatabase({ code: "28P01" })).toMatch(/kata sandi/);
    expect(pesanGalatDatabase(new Error("rahasia-xyz"))).not.toContain("rahasia-xyz");
  });
});
