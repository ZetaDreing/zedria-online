// Sesiones firmadas (HMAC-SHA256): "payload.firma", ambos en base64url.

export interface SessionData {
  p: "twitch" | "kick";
  login: string;
  name?: string;
  uid?: string;
  exp: number;
}

export const SESSION_DAYS = 30;
const enc = new TextEncoder();
const b64url = (bytes: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

async function key(secret: string): Promise<CryptoKey> {
  if (!secret) throw new Error("Falta SESSION_SECRET");
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function signSession(secret: string, data: Omit<SessionData, "exp">): Promise<string> {
  const payload = b64url(enc.encode(JSON.stringify({ ...data, exp: Date.now() + SESSION_DAYS * 86400_000 })));
  const sig = await crypto.subtle.sign("HMAC", await key(secret), enc.encode(payload));
  return `${payload}.${b64url(sig)}`;
}

export async function verifySession(secret: string, token: unknown): Promise<SessionData | null> {
  try {
    if (typeof token !== "string" || !token.includes(".")) return null;
    const [payload, sig] = token.split(".");
    const ok = await crypto.subtle.verify("HMAC", await key(secret), fromB64url(sig), enc.encode(payload));
    if (!ok) return null;
    const data = JSON.parse(new TextDecoder().decode(fromB64url(payload))) as SessionData;
    return data.exp > Date.now() && data.login ? data : null;
  } catch {
    return null;
  }
}
