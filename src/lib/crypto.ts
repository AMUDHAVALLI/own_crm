import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "crypto";

const rawKey = process.env.ENCRYPTION_KEY;

/**
 * 32-byte AES key. Uses ENCRYPTION_KEY when provided; otherwise derives one
 * from NEXTAUTH_SECRET so OAuth tokens are never stored in plain text.
 */
function getKey(): Buffer {
  if (rawKey) {
    const base64 = Buffer.from(rawKey, "base64");
    if (base64.length === 32) return base64;
    const hex = Buffer.from(rawKey, "hex");
    if (hex.length === 32) return hex;
    return scryptSync(rawKey, "pulsecrm-encryption", 32);
  }
  const secret = process.env.NEXTAUTH_SECRET || "pulsecrm-development-secret";
  return scryptSync(secret, "pulsecrm-encryption", 32);
}

/** Encrypts a secret as `iv.tag.ciphertext` (base64url). */
export function encryptSecret(value: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv, tag, encrypted]
    .map((part) => part.toString("base64url"))
    .join(".");
}

export function decryptSecret(payload: string | null | undefined): string {
  if (!payload) return "";
  const [ivPart, tagPart, dataPart] = payload.split(".");
  if (!ivPart || !tagPart || !dataPart) return "";
  try {
    const decipher = createDecipheriv(
      "aes-256-gcm",
      getKey(),
      Buffer.from(ivPart, "base64url")
    );
    decipher.setAuthTag(Buffer.from(tagPart, "base64url"));
    return Buffer.concat([
      decipher.update(Buffer.from(dataPart, "base64url")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    return "";
  }
}

function stateSecret() {
  return process.env.NEXTAUTH_SECRET || "pulsecrm-development-secret";
}

/** Signed OAuth state so callbacks cannot be forged. */
export function signState(payload: Record<string, unknown>): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac("sha256", stateSecret()).update(body).digest("base64url");
  return `${body}.${signature}`;
}

export function verifyState<T extends Record<string, unknown>>(state: string): T | null {
  const [body, signature] = state.split(".");
  if (!body || !signature) return null;
  const expected = createHmac("sha256", stateSecret()).update(body).digest("base64url");
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as T;
  } catch {
    return null;
  }
}

export function randomToken(bytes = 24): string {
  return randomBytes(bytes).toString("base64url");
}
