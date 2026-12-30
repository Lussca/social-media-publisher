import { beforeEach, expect, test, vi } from "vitest";
import type { Client } from "@libsql/client";
import { InstagramError, type InstagramClient } from "@/lib/instagram/client";
import { getConnection, saveToken } from "@/lib/instagram/token";
import { confirmPost, getPost, markPublished, retryTarget, savePost } from "@/lib/posts/repo";
import type { Post } from "@/lib/posts/types";
import { runTick } from "@/lib/publisher";
import { addMinutes, input, now, testDb } from "./helpers";

let db: Client, post: Post;
let fake: { create: ReturnType<typeof vi.fn>; status: ReturnType<typeof vi.fn>; publish: ReturnType<typeof vi.fn> };
const make = () => ({ createReel: fake.create, containerStatus: fake.status, publish: fake.publish }) as unknown as InstagramClient;
const due = addMinutes(now, 540); // 21:00Z, horário de input()
const t = (min: number) => addMinutes(due, min);
const tick = (min: number) => runTick(db, t(min), make);
const ig = async (id = post.id) => (await getPost(db, id))!.targets.find((x) => x.network === "instagram")!;
const fail = (k: InstagramError["kind"]) => () => Promise.reject(new InstagramError(k, "motivo"));

beforeEach(async () => {
  vi.stubEnv("TOKEN_ENCRYPTION_KEY", Buffer.alloc(32, 7).toString("base64"));
  db = await testDb();
  await saveToken(db, "tok", now, (async () => Response.json({ user_id: "99", username: "d" })) as typeof fetch);
  fake = { create: vi.fn(async () => "c1"), status: vi.fn(async () => ({ code: "FINISHED" })), publish: vi.fn(async () => "m1") };
  post = await confirmPost(db, (await savePost(db, input())).id);
});

test("publica em chamadas sucessivas", async () => {
  await tick(0);
  expect((await ig()).status).toBe("processing");
  expect(fake.create).toHaveBeenCalledWith("99", post.videoUrl, "Legenda IG");
  await tick(1);
  expect(await ig()).toMatchObject({ status: "published", externalId: "m1", publishedAt: t(1).toISOString() });
  await tick(2);
  expect(fake.publish).toHaveBeenCalledTimes(1);
});
test("não toca em postagem futura nem em rascunho", async () => {
  await tick(-1);
  await savePost(db, input(), post.id);
  await tick(0);
  expect((await ig()).status).toBe("draft");
  expect(fake.create).not.toHaveBeenCalled();
});
test("chamadas simultâneas criam e publicam uma vez só", async () => {
  await Promise.all([tick(0), tick(0), tick(0)]);
  expect(fake.create).toHaveBeenCalledTimes(1);
  await Promise.all([tick(1), tick(1), tick(1)]);
  expect(fake.publish).toHaveBeenCalledTimes(1);
});
test("vídeo ainda processando espera; parado por 30 min falha", async () => {
  fake.status.mockResolvedValue({ code: "IN_PROGRESS" });
  await tick(0); await tick(1); await tick(29);
  expect((await ig()).status).toBe("processing");
  await tick(31);
  expect(await ig()).toMatchObject({ status: "failed" });
  expect(fake.publish).not.toHaveBeenCalled();
});
test("vídeo recusado falha com motivo", async () => {
  fake.status.mockResolvedValue({ code: "ERROR", detail: "Error code 2207026" });
  await tick(0); await tick(1);
  expect((await ig()).error).toMatch(/formato/);
});
test("resposta perdida ao publicar vira needs_check e não repete", async () => {
  fake.publish.mockImplementation(fail("unknown"));
  await tick(0); await tick(1); await tick(2); await tick(10);
  expect((await ig()).status).toBe("needs_check");
  expect(fake.publish).toHaveBeenCalledTimes(1);
});
test("resposta perdida, mas o Instagram confirma que saiu", async () => {
  fake.publish.mockImplementation(fail("temporary"));
  await tick(0); await tick(1);
  fake.status.mockResolvedValue({ code: "PUBLISHED" });
  await tick(2);
  expect((await ig()).status).toBe("published");
  expect(fake.publish).toHaveBeenCalledTimes(1);
});
test("servidor morto no meio da publicação também vira needs_check", async () => {
  await tick(0);
  await db.execute({ sql: "UPDATE targets SET status='publishing', locked_until=? WHERE id=?", args: [t(4).toISOString(), (await ig()).id] });
  await tick(3);
  expect((await ig()).status).toBe("publishing");
  await tick(5);
  expect((await ig()).status).toBe("needs_check");
  expect(fake.publish).not.toHaveBeenCalled();
});
test("not_ready volta a esperar e publica depois", async () => {
  fake.publish.mockImplementationOnce(fail("not_ready"));
  await tick(0); await tick(1);
  expect((await ig()).status).toBe("processing");
  await tick(2);
  expect((await ig()).status).toBe("published");
});
test("token vencido falha com instrução", async () => {
  fake.create.mockImplementation(fail("auth"));
  await tick(0);
  expect(await ig()).toMatchObject({ status: "failed", error: "Reconecte o Instagram em Ajustes." });
});
test("sem conta conectada falha com instrução", async () => {
  await db.execute("DELETE FROM settings");
  await tick(0);
  expect(await ig()).toMatchObject({ status: "failed", error: "Conecte o Instagram em Ajustes." });
});
test("instabilidade ao criar tenta de novo, até 30 min", async () => {
  fake.create.mockImplementation(fail("temporary"));
  await tick(0); await tick(10);
  expect((await ig()).status).toBe("scheduled");
  await tick(31);
  expect((await ig()).status).toBe("failed");
});
test("painel fora do ar por mais de 1 hora não publica de surpresa; tentar de novo publica", async () => {
  await tick(61);
  expect((await ig()).status).toBe("failed");
  expect(fake.create).not.toHaveBeenCalled();
  await retryTarget(db, (await ig()).id, t(300));
  await tick(301); await tick(302);
  expect((await ig()).status).toBe("published");
});
test("editar e reagendar durante o envio não publica o texto antigo", async () => {
  fake.create.mockImplementationOnce(async () => {
    await savePost(db, input({ targets: { instagram: { caption: "Texto novo" } } }), post.id);
    await confirmPost(db, post.id);
    return "velho";
  });
  await tick(0);
  expect(await ig()).toMatchObject({ status: "scheduled", containerId: undefined });
  await tick(1);
  expect(fake.create).toHaveBeenLastCalledWith("99", post.videoUrl, "Texto novo");
});
test("um erro inesperado numa postagem não segura as outras", async () => {
  const other = await confirmPost(db, (await savePost(db, input())).id);
  fake.create.mockImplementationOnce(async () => { throw new TypeError("bug"); });
  await tick(0);
  expect([(await ig()).status, (await ig(other.id)).status].sort()).toEqual(["processing", "scheduled"]);
});
test("muitas postagens: as antigas em espera não bloqueiam as novas", async () => {
  fake.status.mockResolvedValue({ code: "IN_PROGRESS" });
  const ids = [post.id];
  for (let i = 0; i < 4; i++) ids.push((await confirmPost(db, (await savePost(db, input())).id)).id);
  for (let m = 0; m < 4; m++) await tick(m);
  expect((await Promise.all(ids.map((i) => ig(i)))).map((x) => x.status)).toEqual(Array(5).fill("processing"));
});
test("conferido pelo Lucas: saiu", async () => {
  fake.publish.mockImplementation(fail("unknown"));
  await tick(0); await tick(1); await tick(2);
  await markPublished(db, (await ig()).id, t(5));
  await tick(6);
  expect((await ig()).status).toBe("published");
});

test.each(["rejected", "auth"] as const)("erro %s ao publicar é conferido antes de liberar nova tentativa", async (k) => {
  fake.publish.mockImplementation(fail(k));
  await tick(0); await tick(1);
  expect((await ig()).status).toBe("publishing");
  fake.status.mockResolvedValue({ code: "PUBLISHED" });
  await tick(2);
  expect((await ig()).status).toBe("published");
});
test("recusa confirmada vira erro com o motivo", async () => {
  fake.publish.mockImplementation(fail("rejected"));
  await tick(0); await tick(1); await tick(2);
  expect(await ig()).toMatchObject({ status: "failed", error: "motivo" });
  expect(fake.publish).toHaveBeenCalledTimes(1);
});
test("falha do banco ao ler a conexão não estraga a postagem", async () => {
  const real = db.execute.bind(db);
  const spy = vi.spyOn(db, "execute").mockImplementation(((q: never) => JSON.stringify(q).includes("'instagram'\"") || String(q).includes("key='instagram'") ? Promise.reject(new Error("rede")) : real(q)) as never);
  await expect(tick(0)).rejects.toThrow("rede");
  spy.mockRestore();
  expect((await ig()).status).toBe("scheduled");
  await tick(1);
  expect((await ig()).status).toBe("processing");
});
test("acesso recusado aparece em Ajustes, e chave trocada também", async () => {
  fake.create.mockImplementation(fail("auth"));
  await tick(0);
  expect((await getConnection(db))!.problem).toMatch(/Reconecte/);
  await saveToken(db, "tok", now, (async () => Response.json({ user_id: "99", username: "d" })) as typeof fetch);
  expect((await getConnection(db))!.problem).toBeUndefined();
  vi.stubEnv("TOKEN_ENCRYPTION_KEY", Buffer.alloc(32, 8).toString("base64"));
  await retryTarget(db, (await ig()).id, t(5));
  await tick(6);
  expect((await ig()).status).toBe("failed");
  expect((await getConnection(db))!.problem).toMatch(/Reconecte/);
});
