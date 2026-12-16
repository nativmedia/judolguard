/**
 * Enkripsi refresh token dengan AES-256-GCM.
 *
 * Format tersimpan: "v1:<iv>:<tag>:<ciphertext>" (base64url). AAD mengikat ciphertext ke
 * ID channel, sehingga rahasia satu channel tidak bisa dipindah ke baris channel lain.
 * Kunci 32 byte dari env TOKEN_ENC_KEY (base64). Buat dengan: openssl rand -base64 32
 */
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const VERSI = "v1";

export class EnkripsiError extends Error {
  readonly name = "EnkripsiError";
}

/** Baca kunci dari string base64 (TOKEN_ENC_KEY). Melempar bila bukan 32 byte. */
export function bacaKunci(base64: string | undefined): Buffer {
  if (!base64) throw new EnkripsiError("TOKEN_ENC_KEY belum diisi");
  const k = Buffer.from(base64.trim(), "base64");
  if (k.length !== 32) throw new EnkripsiError("TOKEN_ENC_KEY harus 32 byte (base64). Buat dengan: openssl rand -base64 32");
  return k;
}

export function enkripsiToken(teks: string, kunci: Buffer, aad: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", kunci, iv);
  c.setAAD(Buffer.from(aad, "utf8"));
  const isi = Buffer.concat([c.update(teks, "utf8"), c.final()]);
  const tag = c.getAuthTag();
  return [VERSI, iv.toString("base64url"), tag.toString("base64url"), isi.toString("base64url")].join(":");
}

export function dekripsiToken(tersimpan: string, kunci: Buffer, aad: string): string {
  const bagian = tersimpan.split(":");
  if (bagian.length !== 4 || bagian[0] !== VERSI) throw new EnkripsiError("Format token terenkripsi tidak dikenal");
  const [, ivB64, tagB64, isiB64] = bagian as [string, string, string, string];
  try {
    const d = createDecipheriv("aes-256-gcm", kunci, Buffer.from(ivB64, "base64url"));
    d.setAAD(Buffer.from(aad, "utf8"));
    d.setAuthTag(Buffer.from(tagB64, "base64url"));
    return Buffer.concat([d.update(Buffer.from(isiB64, "base64url")), d.final()]).toString("utf8");
  } catch {
    // Jangan sertakan detail apa pun tentang isi token di pesan error.
    throw new EnkripsiError("Gagal mendekripsi token (kunci salah atau data rusak)");
  }
}

/** AAD standar untuk refresh token sebuah channel. */
export function aadChannel(channelId: string): string {
  return `judolguard:channel_secrets:${channelId}`;
}
