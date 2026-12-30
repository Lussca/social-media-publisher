import { beforeEach, expect, test } from "vitest";
import type { Client } from "@libsql/client";
import { createSession, isValidSession, verifyPin } from "@/lib/auth";
import { addDays, addMinutes, now, testDb } from "./helpers";

let db: Client;
beforeEach(async () => {
  process.env.PANEL_PIN = "482913";
  process.env.SESSION_SECRET = "segredo-de-teste-com-mais-de-32-caracteres";
  db = await testDb();
});

test("aceita o PIN correto", async () => expect(await verifyPin(db, "482913", now)).toBe("ok"));
test("recusa o PIN errado", async () => expect(await verifyPin(db, "111111", now)).toBe("wrong"));
test("bloqueia após 5 erros, mesmo com o PIN certo", async () => {
  for (let i = 0; i < 5; i++) await verifyPin(db, "000000", now);
  expect(await verifyPin(db, "482913", now)).toBe("locked");
  expect(await verifyPin(db, "482913", addMinutes(now, 16))).toBe("ok");
});
test("acertar zera a contagem de erros", async () => {
  for (let i = 0; i < 4; i++) await verifyPin(db, "000000", now);
  await verifyPin(db, "482913", now);
  for (let i = 0; i < 4; i++) await verifyPin(db, "000000", now);
  expect(await verifyPin(db, "482913", now)).toBe("ok");
});
test("depois do bloqueio, a contagem recomeça", async () => {
  for (let i = 0; i < 5; i++) await verifyPin(db, "000000", now);
  expect(await verifyPin(db, "000000", addMinutes(now, 16))).toBe("wrong");
  expect(await verifyPin(db, "482913", addMinutes(now, 16))).toBe("ok");
});
test("PIN configurado com menos de 6 dígitos é erro", async () => {
  process.env.PANEL_PIN = "1234";
  await expect(verifyPin(db, "1234", now)).rejects.toThrow(/PANEL_PIN/);
});
test("sessão válida é aceita", async () => expect(await isValidSession(await createSession(now), now)).toBe(true));
test("recusa sessão adulterada", async () =>
  expect(await isValidSession((await createSession(now)) + "x", now)).toBe(false));
test("recusa sessão ausente", async () => expect(await isValidSession(undefined, now)).toBe(false));
test("recusa validade esticada", async () => {
  const [, sig] = (await createSession(now)).split(".");
  expect(await isValidSession(`${addDays(now, 900).getTime()}.${sig}`, now)).toBe(false);
});
test("sessão vence em 30 dias", async () =>
  expect(await isValidSession(await createSession(now), addDays(now, 31))).toBe(false));
