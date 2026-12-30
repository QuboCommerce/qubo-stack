import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";

/**
 * AES-256-GCM with a key derived from the instance secret. Rotating
 * QUBO_PREVIEW_SECRET (or BETTER_AUTH_SECRET in dev) means re-entering saved keys.
 */
const sealKey = () => {
  const secret = process.env.QUBO_PREVIEW_SECRET?.trim() || process.env.BETTER_AUTH_SECRET?.trim();
  if (!secret) throw new Error("QUBO_PREVIEW_SECRET is required to store API keys.");
  // The label predates other uses; changing it would make every saved key unreadable.
  return createHmac("sha256", secret).update("qubo-ai-keys").digest();
};

export function sealSecret(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", sealKey(), iv);
  const body = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return `v1.${iv.toString("base64url")}.${c.getAuthTag().toString("base64url")}.${body.toString("base64url")}`;
}

/** Null when the secret changed or the value was tampered with. */
export function openSecret(sealed: string): string | null {
  const [v, iv, tag, body] = sealed.split(".");
  if (v !== "v1" || !iv || !tag || body === undefined) return null;
  try {
    const d = createDecipheriv("aes-256-gcm", sealKey(), Buffer.from(iv, "base64url"));
    d.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([d.update(Buffer.from(body, "base64url")), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}
