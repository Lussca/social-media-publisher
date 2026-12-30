import { beforeEach, expect, test, vi } from "vitest";
import type { Client } from "@libsql/client";
import { createInstagramClient, InstagramError } from "@/lib/instagram/client";
import { disconnect, getConnection, getToken, refreshTokenIfDue, saveToken } from "@/lib/instagram/token";
import { addDays, addMinutes, now, testDb, VIDEO } from "./helpers";

const TOKEN = "IGAA-segredo-123";
let db: Client;
beforeEach(async () => {
  vi.stubEnv("TOKEN_ENCRYPTION_KEY", Buffer.alloc(32, 7).toString("base64"));
  db = await testDb();
});
const reply = (body: unknown, status = 200) => vi.fn(async () => Response.json(body, { status })) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
const kind = async (p: Promise<unknown>) => { try { await p; } catch (e) { return (e as InstagramError).kind; } };

test("cria o Reel com tipo, vídeo e legenda", async () => {
  const f = reply({ id: "c1" });
  expect(await createInstagramClient(TOKEN, f).createReel("99", VIDEO, "Oi & tchau")).toBe("c1");
  const [url, init] = f.mock.calls[0];
  expect(url).toMatch(/^https:\/\/graph\.instagram\.com\/v\d+\.0\/99\/media$/);
  expect(url).not.toContain(TOKEN);
  expect(Object.fromEntries(init.body)).toMatchObject({ media_type: "REELS", video_url: VIDEO, caption: "Oi & tchau" });
});
test("publica e consulta situação", async () => {
  expect(await createInstagramClient(TOKEN, reply({ id: "m1" })).publish("99", "c1")).toBe("m1");
  expect(await createInstagramClient(TOKEN, reply({ status_code: "ERROR", status: "Error 2207026" })).containerStatus("c1")).toEqual({ code: "ERROR", detail: "Error 2207026" });
});
test("aceita os dois formatos de resposta da conta", async () => {
  const me = { user_id: "99", username: "delukhatcg" };
  for (const r of [me, { data: [me] }]) expect(await createInstagramClient(TOKEN, reply(r)).me()).toEqual({ id: "99", username: "delukhatcg" });
});
test.each([
  [{ error: { code: 190 } }, 400, "auth"],
  [{ error: { code: 10 } }, 403, "auth"],
  [{ error: { code: 100, message: "ruim" } }, 400, "rejected"],
  [{ error: { code: 9, error_subcode: 2207042 } }, 400, "rejected"],
  [{ error: { code: 9007, error_subcode: 2207027 } }, 400, "not_ready"],
  [{ error: { code: 4 } }, 400, "temporary"],
  [{ error: { code: 1 } }, 429, "temporary"],
  [{ error: { code: 2 } }, 500, "temporary"],
  [{ error: { code: -1, error_subcode: 2207001 } }, 400, "temporary"],
  [{ error: { code: -2 } }, 400, "temporary"],
  [{ error: { code: 100, is_transient: true } }, 400, "temporary"],
  [{ semId: true }, 200, "unknown"],
])("erro %j vira %s %s", async (body, status, expected) =>
  expect(await kind(createInstagramClient(TOKEN, reply(body, status)).publish("99", "c1"))).toBe(expected));
test("queda de rede vira unknown e nenhum erro mostra o token", async () => {
  const f = vi.fn(async () => { throw new Error(`falhou em https://x?access_token=${TOKEN}`); }) as unknown as typeof fetch;
  const e = await createInstagramClient(TOKEN, f).publish("99", "c1").catch((x) => x);
  expect(e.kind).toBe("unknown");
  const g = await createInstagramClient(TOKEN, reply({ error: { code: 100, message: `token ${TOKEN} ruim` } }, 400)).publish("9", "c").catch((x) => x);
  for (const x of [e, g]) expect(`${x.message}${x.stack}${JSON.stringify(x)}`).not.toContain(TOKEN);
});

const meReply = () => reply({ user_id: "99", username: "delukhatcg" });
test("token é conferido, guardado cifrado e lido de volta", async () => {
  expect(await saveToken(db, TOKEN, now, meReply())).toEqual({ username: "delukhatcg" });
  expect(JSON.stringify((await db.execute("SELECT * FROM settings")).rows)).not.toContain(TOKEN);
  expect(await getToken(db)).toEqual({ token: TOKEN, igId: "99" });
  expect(await getConnection(db)).toEqual({ username: "delukhatcg", refreshedAt: now.toISOString(), problem: undefined });
  await disconnect(db);
  expect(await getToken(db)).toBeNull();
});
test("token recusado não é guardado", async () => {
  await expect(saveToken(db, TOKEN, now, reply({ error: { code: 190 } }, 400))).rejects.toThrow(InstagramError);
  expect(await getToken(db)).toBeNull();
});
test("renova com 7 dias, não com 6; falha vira aviso e some quando volta", async () => {
  await saveToken(db, TOKEN, now, meReply());
  const f = reply({ access_token: "NOVO", expires_in: 5184000 });
  expect(await refreshTokenIfDue(db, addDays(now, 6), f)).toBe("not_due");
  expect(f).not.toHaveBeenCalled();
  expect(await refreshTokenIfDue(db, addDays(now, 7), reply({ error: { code: 190 } }, 400))).toBe("failed");
  expect((await getConnection(db))!.problem).toMatch(/Reconecte/);
  expect((await getToken(db))!.token).toBe(TOKEN);
  expect(await refreshTokenIfDue(db, addMinutes(addDays(now, 7), 60), f)).toBe("refreshed");
  expect((await getToken(db))!.token).toBe("NOVO");
  expect((await getConnection(db))!.problem).toBeUndefined();
});
test("sem conexão não há o que renovar", async () => expect(await refreshTokenIfDue(db, now, reply({}))).toBe("not_due"));
