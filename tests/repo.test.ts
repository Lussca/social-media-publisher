import { beforeEach, expect, test } from "vitest";
import type { Client } from "@libsql/client";
import { confirmPost, deletePost, getPost, InvalidTransitionError, listPosts, markPublished, PostLockedError, retryTarget, savePost } from "@/lib/posts/repo";
import type { Network, Post, TargetStatus } from "@/lib/posts/types";
import { migrate } from "@/lib/db";
import { input, now, testDb } from "./helpers";

let db: Client;
beforeEach(async () => { db = await testDb(); });
const target = (p: Post, n: Network) => p.targets.find((t) => t.network === n)!;
const force = (id: string, s: TargetStatus) =>
  db.execute({ sql: "UPDATE targets SET status=?, container_id='c1', container_created_at='x', error='e' WHERE id=?", args: [s, id] });

test("salva tudo como rascunho e lê igual", async () => {
  const p = await savePost(db, input());
  expect(p.targets.map((t) => t.status)).toEqual(["draft", "draft", "draft"]);
  expect(target(p, "youtube").fields.tags).toEqual(["pokemon tcg", "delukhatcg"]);
  expect(await getPost(db, p.id)).toEqual(p);
});
test("confirmar agenda o Instagram e deixa os outros por fazer", async () => {
  const p = await confirmPost(db, (await savePost(db, input())).id);
  expect(p.targets.map((t) => [t.network, t.status])).toEqual([["instagram", "scheduled"], ["youtube", "todo"], ["tiktok", "todo"]]);
});
test.each(["processing", "publishing", "published", "needs_check"] as const)("Instagram em %s trava edição e exclusão", async (s) => {
  const p = await savePost(db, input());
  await force(target(p, "instagram").id, s);
  await expect(savePost(db, input({ title: "Outro" }), p.id)).rejects.toThrow(PostLockedError);
  await expect(deletePost(db, p.id)).rejects.toThrow(PostLockedError);
  expect((await getPost(db, p.id))!.title).toBe("Abrindo a coleção nova");
});
test("editar mantém status das assistidas e pede nova confirmação do Instagram", async () => {
  const p = await confirmPost(db, (await savePost(db, input())).id);
  await markPublished(db, target(p, "youtube").id, now);
  const e = await savePost(db, input({ title: "Novo" }), p.id);
  expect(e.title).toBe("Novo");
  expect(e.targets.map((t) => t.status)).toEqual(["draft", "published", "todo"]);
});
test("desmarcar rede remove o destino, menos se já foi publicado", async () => {
  const p = await confirmPost(db, (await savePost(db, input())).id);
  await markPublished(db, target(p, "youtube").id, now);
  const e = await savePost(db, input({ targets: { instagram: { caption: "x" } } }), p.id);
  expect(e.targets.map((t) => t.network)).toEqual(["instagram", "youtube"]);
});
test("marcar publicado aceita todo e needs_check, recusa scheduled", async () => {
  const p = await confirmPost(db, (await savePost(db, input())).id);
  await markPublished(db, target(p, "tiktok").id, now);
  expect(target((await getPost(db, p.id))!, "tiktok")).toMatchObject({ status: "published", publishedAt: now.toISOString() });
  const ig = target(p, "instagram").id;
  await expect(markPublished(db, ig, now)).rejects.toThrow(InvalidTransitionError);
  await force(ig, "needs_check");
  await markPublished(db, ig, now);
});
test("tentar de novo limpa os restos da tentativa", async () => {
  const p = await confirmPost(db, (await savePost(db, input())).id);
  const ig = target(p, "instagram").id;
  await expect(retryTarget(db, ig, now)).rejects.toThrow(InvalidTransitionError);
  await force(ig, "failed");
  await retryTarget(db, ig, now);
  const t = target((await getPost(db, p.id))!, "instagram");
  expect(t.status).toBe("scheduled");
  expect([t.containerId, t.containerCreatedAt, t.error]).toEqual([undefined, undefined, undefined]);
});
test("lista por período, em ordem", async () => {
  await savePost(db, input({ title: "B", scheduledAt: "2027-01-20T10:00:00.000Z" }));
  await savePost(db, input({ title: "A", scheduledAt: "2027-01-10T10:00:00.000Z" }));
  await savePost(db, input({ title: "Fev", scheduledAt: "2027-02-10T10:00:00.000Z" }));
  const l = await listPosts(db, "2027-01-01T03:00:00.000Z", "2027-02-01T03:00:00.000Z");
  expect(l.map((p) => [p.title, p.targets.length])).toEqual([["A", 3], ["B", 3]]);
});
test("excluir remove postagem e destinos", async () => {
  const p = await savePost(db, input());
  await deletePost(db, p.id);
  expect(await getPost(db, p.id)).toBeNull();
  expect((await db.execute("SELECT * FROM targets")).rows.length).toBe(0);
});

test("banco antigo, sem a coluna nova, é atualizado sem perder dados", async () => {
  await savePost(db, input());
  await db.execute("ALTER TABLE targets DROP COLUMN due_at");
  await migrate(db); await migrate(db);
  expect((await db.execute("SELECT due_at FROM targets")).rows).toHaveLength(3);
});
