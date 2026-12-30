import { beforeEach, expect, test, vi } from "vitest";
import type { Client } from "@libsql/client";
import { cleanupVideos, dueForHousekeeping, removeOrphans } from "@/lib/cleanup";
import { confirmPost, getPost, markPublished, savePost } from "@/lib/posts/repo";
import { addMinutes, input, now, testDb, VIDEO } from "./helpers";

let db: Client, id: string;
const h = (n: number) => addMinutes(now, n * 60);
beforeEach(async () => {
  db = await testDb();
  const p = await confirmPost(db, (await savePost(db, input({ targets: { youtube: { title: "a" }, tiktok: {} } }))).id);
  id = p.id;
  await markPublished(db, p.targets[0].id, h(-5));
  await markPublished(db, p.targets[1].id, now);
});
const url = async () => (await getPost(db, id))!.videoUrl;

test("apaga 24 h depois da última rede, não antes", async () => {
  const del = vi.fn(async () => {});
  expect(await cleanupVideos(db, h(23), del)).toBe(0);
  expect(await cleanupVideos(db, h(24), del)).toBe(1);
  expect(del).toHaveBeenCalledExactlyOnceWith(VIDEO);
  expect(await url()).toBeUndefined();
});
test.each(["todo", "failed", "needs_check", "scheduled", "draft"])("mantém se alguma rede está em %s", async (s) => {
  await db.execute({ sql: "UPDATE targets SET status=? WHERE network='tiktok'", args: [s] });
  expect(await cleanupVideos(db, h(100), async () => {})).toBe(0);
});
test("se apagar falhar, guarda o endereço para tentar depois", async () => {
  expect(await cleanupVideos(db, h(24), async () => { throw new Error("x"); })).toBe(0);
  expect(await url()).toBe(VIDEO);
});
test("vídeo usado por outra postagem não é apagado", async () => {
  await savePost(db, input());
  const del = vi.fn(async () => {});
  await cleanupVideos(db, h(24), del);
  expect(del).not.toHaveBeenCalled();
});
test("remove só vídeos sem dono com mais de 24 h", async () => {
  const del = vi.fn(async () => {});
  const list = async () => [
    { url: VIDEO, uploadedAt: h(-48) }, { url: "https://x/velho.mp4", uploadedAt: h(-25) }, { url: "https://x/novo.mp4", uploadedAt: h(-1) },
  ];
  expect(await removeOrphans(db, now, list, del)).toBe(1);
  expect(del).toHaveBeenCalledExactlyOnceWith("https://x/velho.mp4");
});
test("faxina no máximo uma vez por hora, mesmo com chamadas simultâneas", async () => {
  expect((await Promise.all([dueForHousekeeping(db, now), dueForHousekeeping(db, now)])).filter(Boolean)).toHaveLength(1);
  expect(await dueForHousekeeping(db, addMinutes(now, 59))).toBe(false);
  expect(await dueForHousekeeping(db, addMinutes(now, 60))).toBe(true);
});
