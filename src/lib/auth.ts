import { createHash, timingSafeEqual } from "node:crypto";
import type { Client } from "@libsql/client";

export { createSession, isValidSession, SESSION_COOKIE, SESSION_DAYS } from "./session";

const MAX_ERRORS = 5;
const LOCK_MS = 15 * 60_000;
const hash = (s: string) => createHash("sha256").update(s).digest();

export async function verifyPin(db: Client, pin: string, now: Date): Promise<"ok" | "wrong" | "locked"> {
  const expected = process.env.PANEL_PIN ?? "";
  if (!/^\d{6,}$/.test(expected)) throw new Error("PANEL_PIN precisa ter 6 dígitos ou mais.");
  const iso = now.toISOString();

  const lock = await db.execute("SELECT value FROM settings WHERE key='pin_locked_until'");
  if (lock.rows.length) {
    if (String(lock.rows[0].value) > iso) return "locked";
    const cleared = await db.execute({ sql: "DELETE FROM settings WHERE key='pin_locked_until' AND value<=?", args: [iso] });
    if (cleared.rowsAffected) await resetErrors(db);
  }

  // Conta a tentativa antes de comparar: tentativas simultâneas não furam o limite.
  const r = await db.execute({
    sql: `INSERT INTO settings(key,value,updated_at) VALUES('pin_errors','1',?)
          ON CONFLICT(key) DO UPDATE SET value=CAST(CAST(value AS INTEGER)+1 AS TEXT), updated_at=excluded.updated_at
          RETURNING value`,
    args: [iso],
  });
  const tries = Number(r.rows[0].value);
  if (tries <= MAX_ERRORS && timingSafeEqual(hash(pin), hash(expected))) {
    await resetErrors(db);
    return "ok";
  }
  if (tries >= MAX_ERRORS) {
    await db.execute({
      sql: "INSERT OR IGNORE INTO settings(key,value,updated_at) VALUES('pin_locked_until',?,?)",
      args: [new Date(now.getTime() + LOCK_MS).toISOString(), iso],
    });
  }
  return tries > MAX_ERRORS ? "locked" : "wrong";
}

const resetErrors = (db: Client) => db.execute("DELETE FROM settings WHERE key='pin_errors'");
