import { sessionSecret } from "./secrets";

export const SESSION_COOKIE = "dp_session";
export const SESSION_DAYS = 30;

async function key(): Promise<CryptoKey> {
  const secret = sessionSecret();
  if (!secret) throw new Error("Falta o segredo do GitHub, ou SESSION_SECRET tem menos de 32 caracteres.");
  return crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

/** Cookie no formato "<expira em ms>.<assinatura em hex>". */
export async function createSession(now: Date): Promise<string> {
  const exp = String(now.getTime() + SESSION_DAYS * 86_400_000);
  const sig = await crypto.subtle.sign("HMAC", await key(), new TextEncoder().encode(exp));
  return `${exp}.${Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

export async function isValidSession(cookie: string | undefined, now: Date): Promise<boolean> {
  const m = /^(\d{1,15})\.([0-9a-f]{64})$/.exec(cookie ?? "");
  if (!m) return false;
  const sig = Uint8Array.from(m[2].match(/../g)!, (h) => parseInt(h, 16));
  if (!(await crypto.subtle.verify("HMAC", await key(), sig, new TextEncoder().encode(m[1])))) return false;
  return Number(m[1]) > now.getTime();
}
