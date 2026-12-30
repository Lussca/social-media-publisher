import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import type { Client } from "@libsql/client";
import { createInstagramClient, InstagramError } from "./client";

const RENEW_AFTER_MS = 7 * 86_400_000; // o acesso vale 60 dias
type Saved = { secret: string; igId: string; username: string; refreshedAt: string; problem?: string };

function key(): Buffer {
  const k = Buffer.from(process.env.TOKEN_ENCRYPTION_KEY ?? "", "base64");
  if (k.length !== 32) throw new Error("TOKEN_ENCRYPTION_KEY precisa ter 32 bytes em base64.");
  return k;
}
export const canStoreToken = () => Buffer.from(process.env.TOKEN_ENCRYPTION_KEY ?? "", "base64").length === 32;

function encrypt(text: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), data]).toString("base64");
}
function decrypt(secret: string): string {
  const b = Buffer.from(secret, "base64");
  const d = createDecipheriv("aes-256-gcm", key(), b.subarray(0, 12), { authTagLength: 16 });
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
}

async function load(db: Client): Promise<{ raw: string; saved: Saved } | null> {
  const r = await db.execute("SELECT value FROM settings WHERE key='instagram'");
  return r.rows.length ? { raw: String(r.rows[0].value), saved: JSON.parse(String(r.rows[0].value)) } : null;
}

export async function saveToken(db: Client, token: string, now: Date, fetchFn?: typeof fetch): Promise<{ username: string }> {
  const me = await createInstagramClient(token, fetchFn).me();
  const saved: Saved = { secret: encrypt(token), igId: me.id, username: me.username, refreshedAt: now.toISOString() };
  await db.execute({
    sql: "INSERT INTO settings(key,value,updated_at) VALUES('instagram',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at",
    args: [JSON.stringify(saved), now.toISOString()],
  });
  return { username: me.username };
}

/** A chave de cifra mudou ou sumiu: só reconectar resolve. Falha do banco não entra aqui. */
export class TokenUnreadableError extends Error {}

export async function getToken(db: Client): Promise<{ token: string; igId: string } | null> {
  const s = (await load(db))?.saved;
  if (!s) return null;
  let token: string;
  try {
    token = decrypt(s.secret);
  } catch {
    throw new TokenUnreadableError("Não foi possível abrir o acesso guardado.");
  }
  return { token, igId: s.igId };
}

const LOST = "O acesso ao Instagram venceu ou foi retirado. Reconecte a conta.";
/** Faz Ajustes e o calendário avisarem que é preciso reconectar. */
export async function markLost(db: Client, now: Date): Promise<void> {
  const cur = await load(db);
  if (!cur || cur.saved.problem === LOST) return;
  await db.execute({ sql: "UPDATE settings SET value=?, updated_at=? WHERE key='instagram' AND value=?", args: [JSON.stringify({ ...cur.saved, problem: LOST }), now.toISOString(), cur.raw] });
}

export type Connection = { username: string; refreshedAt: string; problem?: string };
export async function getConnection(db: Client): Promise<Connection | null> {
  const s = (await load(db))?.saved;
  return s ? { username: s.username, refreshedAt: s.refreshedAt, problem: s.problem } : null;
}

export const disconnect = (db: Client) => db.execute("DELETE FROM settings WHERE key='instagram'");

export async function refreshTokenIfDue(db: Client, now: Date, fetchFn?: typeof fetch): Promise<"refreshed" | "not_due" | "failed"> {
  const cur = await load(db);
  if (!cur || now.getTime() - Date.parse(cur.saved.refreshedAt) < RENEW_AFTER_MS) return "not_due";
  // Só grava se ninguém reconectou a conta enquanto a renovação acontecia.
  const store = (s: Saved) =>
    db.execute({ sql: "UPDATE settings SET value=?, updated_at=? WHERE key='instagram' AND value=?", args: [JSON.stringify(s), now.toISOString(), cur.raw] });
  try {
    const token = await createInstagramClient(decrypt(cur.saved.secret), fetchFn).refresh();
    await store({ ...cur.saved, secret: encrypt(token), refreshedAt: now.toISOString(), problem: undefined });
    return "refreshed";
  } catch (e) {
    const auth = e instanceof InstagramError && e.kind === "auth";
    await store({ ...cur.saved, problem: auth ? LOST : "A renovação do acesso falhou. O painel tenta de novo a cada hora." });
    return "failed";
  }
}
