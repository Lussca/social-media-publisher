import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, expect, test, vi } from "vitest";
import { input } from "./helpers";

const blob = vi.hoisted(() => ({ del: vi.fn(async () => {}), head: vi.fn(async (): Promise<object> => ({})), BlobNotFoundError: class extends Error {} }));
vi.mock("@vercel/blob", () => blob);
process.env.TURSO_DATABASE_URL = `file:${join(mkdtempSync(join(tmpdir(), "dp-api-")), "t.db")}`;
process.env.SESSION_SECRET = "segredo-de-teste-com-mais-de-32-caracteres";
const at = (min: number) => new Date(Date.now() + min * 60_000).toISOString();
const req = (method: string, body?: unknown) =>
  new Request("http://localhost/api", { method, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

let posts: typeof import("@/app/api/posts/route"), one: typeof import("@/app/api/posts/[id]/route");
let confirm: typeof import("@/app/api/posts/[id]/confirm/route"), upload: typeof import("@/app/api/upload/route");
let published: typeof import("@/app/api/targets/[id]/published/route");
let db: import("@libsql/client").Client;
beforeAll(async () => {
  posts = await import("@/app/api/posts/route");
  one = await import("@/app/api/posts/[id]/route");
  confirm = await import("@/app/api/posts/[id]/confirm/route");
  upload = await import("@/app/api/upload/route");
  published = await import("@/app/api/targets/[id]/published/route");
  db = await (await import("@/lib/db")).getDb();
});
const create = async (over = {}) => (await (await posts.POST(req("POST", input({ scheduledAt: at(60), ...over })))).json()).post;

test("entrada inválida devolve 400 com os campos", async () => {
  const r = await posts.POST(req("POST", input({ title: "", targets: {} })));
  expect(r.status).toBe(400);
  expect((await r.json()).issues.map((i: { field: string }) => i.field)).toEqual(expect.arrayContaining(["title", "targets"]));
});
test("corpo que não é JSON devolve 400", async () => expect((await posts.POST(req("POST", "{oi"))).status).toBe(400));
test("válida devolve 201", async () => {
  const r = await posts.POST(req("POST", input({ scheduledAt: at(60) })));
  expect(r.status).toBe(201);
  expect((await r.json()).post.targets).toHaveLength(3);
});
test("confirmar agenda; horário já passado devolve 400", async () => {
  const p = await create();
  expect((await confirm.POST(req("POST"), ctx(p.id))).status).toBe(200);
  const late = await create();
  await db.execute({ sql: "UPDATE posts SET scheduled_at=? WHERE id=?", args: [at(-1), late.id] });
  expect((await confirm.POST(req("POST"), ctx(late.id))).status).toBe(400);
});
test("postagem travada devolve 409", async () => {
  const p = await create();
  await db.execute({ sql: "UPDATE targets SET status='publishing' WHERE post_id=? AND network='instagram'", args: [p.id] });
  expect((await one.PUT(req("PUT", input({ scheduledAt: at(90) })), ctx(p.id))).status).toBe(409);
  expect((await one.DELETE(req("DELETE"), ctx(p.id))).status).toBe(409);
});
test("inexistente devolve 404", async () => {
  expect((await one.PUT(req("PUT", input({ scheduledAt: at(90) })), ctx("nada"))).status).toBe(404);
  expect((await one.DELETE(req("DELETE"), ctx("nada"))).status).toBe(404);
});
test("texto de postagem atrasada só com redes assistidas pode ser corrigido sem mudar a data", async () => {
  const targets = { youtube: { title: "Oi" } };
  const p = await create({ targets });
  await confirm.POST(req("POST"), ctx(p.id));
  const past = at(-60);
  await db.execute({ sql: "UPDATE posts SET scheduled_at=? WHERE id=?", args: [past, p.id] });
  expect((await one.PUT(req("PUT", input({ scheduledAt: past, targets: { youtube: { title: "Corrigido" } } })), ctx(p.id))).status).toBe(200);
  expect((await one.PUT(req("PUT", input({ scheduledAt: past })), ctx(p.id))).status).toBe(400);
});
test("marcar como publicado", async () => {
  const p = await create();
  await confirm.POST(req("POST"), ctx(p.id));
  const [ig, yt] = p.targets;
  expect((await published.POST(req("POST"), ctx(yt.id))).status).toBe(200);
  expect((await published.POST(req("POST"), ctx(ig.id))).status).toBe(409);
});
test("envio de vídeo sem sessão devolve 401", async () => {
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "vercel_blob_rw_abc_def");
  expect((await upload.POST(req("POST", { type: "blob.generate-client-token", payload: { pathname: "a.mp4", multipart: false, clientPayload: null } }))).status).toBe(401);
});

const vid = (n: number) => `https://abc.public.blob.vercel-storage.com/videos/v${n}.mp4`;
test("salvar duas vezes com o mesmo id não cria postagem repetida", async () => {
  const id = crypto.randomUUID();
  const body = { ...input({ scheduledAt: at(60), title: "Única" }), id };
  expect((await posts.POST(req("POST", body))).status).toBe(201);
  expect((await posts.POST(req("POST", body))).status).toBe(201);
  expect((await db.execute("SELECT 1 FROM posts WHERE title='Única'")).rows).toHaveLength(1);
  expect((await posts.POST(req("POST", { ...body, id: "../x" }))).status).toBe(400);
});
test("vídeo usado por outra postagem não é apagado; sem dono, é", async () => {
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "t");
  const [a, b] = [await create({ videoUrl: vid(1) }), await create({ videoUrl: vid(1) })];
  blob.del.mockClear();
  await one.DELETE(req("DELETE"), ctx(a.id));
  expect(blob.del).not.toHaveBeenCalled();
  await one.PUT(req("PUT", input({ scheduledAt: at(60), videoUrl: vid(2) })), ctx(b.id));
  expect(blob.del).toHaveBeenCalledExactlyOnceWith(vid(1));
});
test("aba antiga não sobrescreve a mudança feita em outra", async () => {
  const p = await create();
  const put = (version: string, title: string) => one.PUT(req("PUT", { ...input({ scheduledAt: at(60), title }), version }), ctx(p.id));
  await new Promise((r) => setTimeout(r, 5));
  const r = await put(p.version, "Aba A");
  expect(r.status).toBe(200);
  expect((await put(p.version, "Aba B")).status).toBe(409);
  expect((await put((await r.json()).post.version, "Aba A de novo")).status).toBe(200);
});
test("vídeo que já foi apagado é avisado ao salvar e ao confirmar; instabilidade não bloqueia", async () => {
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "t");
  const p = await create({ videoUrl: vid(9) });
  blob.head.mockRejectedValue(new blob.BlobNotFoundError());
  const r = await posts.POST(req("POST", input({ scheduledAt: at(60), videoUrl: vid(9) })));
  expect(r.status).toBe(400);
  expect((await r.json()).issues[0].field).toBe("videoUrl");
  expect((await confirm.POST(req("POST"), ctx(p.id))).status).toBe(400);
  blob.head.mockRejectedValue(new Error("rede"));
  expect((await confirm.POST(req("POST"), ctx(p.id))).status).toBe(200);
  blob.head.mockResolvedValue({});
});
