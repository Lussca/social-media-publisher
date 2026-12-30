import type { Client } from "@libsql/client";
import { del, list } from "@vercel/blob";
import { refreshTokenIfDue } from "./instagram/token";

const DAY = 86_400_000;
type Del = (url: string) => Promise<void>;
type StoredVideo = { url: string; uploadedAt: Date };

/** Apaga o vídeo 24 h depois que a última rede foi publicada. */
export async function cleanupVideos(db: Client, now: Date, remove: Del): Promise<number> {
  const { rows } = await db.execute({
    sql: `SELECT p.id, p.video_url FROM posts p JOIN targets t ON t.post_id=p.id
          WHERE p.video_url IS NOT NULL AND NOT EXISTS (SELECT 1 FROM posts o WHERE o.video_url=p.video_url AND o.id<>p.id)
          GROUP BY p.id HAVING SUM(t.status<>'published')=0 AND MAX(t.published_at)<=?`,
    args: [new Date(now.getTime() - DAY).toISOString()],
  });
  let n = 0;
  for (const r of rows) {
    try {
      await remove(String(r.video_url));
      await db.execute({ sql: "UPDATE posts SET video_url=NULL, video_type=NULL WHERE id=? AND video_url=?", args: [r.id, r.video_url] });
      n++;
    } catch (e) {
      console.error("Não foi possível apagar um vídeo antigo:", e instanceof Error ? e.message : e);
    }
  }
  return n;
}

/** Apaga vídeos enviados e abandonados antes de salvar a postagem. */
export async function removeOrphans(db: Client, now: Date, stored: () => Promise<StoredVideo[]>, remove: Del): Promise<number> {
  const old = (await stored()).filter((v) => now.getTime() - v.uploadedAt.getTime() > DAY);
  if (!old.length) return 0;
  const used = new Set((await db.execute("SELECT video_url FROM posts WHERE video_url IS NOT NULL")).rows.map((r) => String(r.video_url)));
  const loose = old.filter((v) => !used.has(v.url));
  for (const v of loose) await remove(v.url);
  return loose.length;
}

/** Marca que o agendador chamou, para o painel avisar quando ele parar. */
export const recordTick = (db: Client, now: Date) =>
  db.execute({
    sql: "INSERT INTO settings(key,value,updated_at) VALUES('last_tick',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at",
    args: [now.toISOString(), now.toISOString()],
  });

export async function lastTick(db: Client): Promise<string | null> {
  const r = await db.execute("SELECT value FROM settings WHERE key='last_tick'");
  return r.rows.length ? String(r.rows[0].value) : null;
}

export async function dueForHousekeeping(db: Client, now: Date): Promise<boolean> {
  const iso = now.toISOString();
  const r = await db.execute({
    sql: `INSERT INTO settings(key,value,updated_at) VALUES('housekeeping_at',?,?)
          ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at WHERE settings.value<=?`,
    args: [iso, iso, new Date(now.getTime() - 3_600_000).toISOString()],
  });
  return r.rowsAffected > 0;
}

async function storedVideos(): Promise<StoredVideo[]> {
  const all: StoredVideo[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix: "videos/", cursor });
    all.push(...page.blobs);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return all;
}

/** Roda no máximo uma vez por hora. Cada parte é independente: a falha de uma não impede as outras. */
export async function housekeeping(db: Client, now: Date): Promise<void> {
  if (!(await dueForHousekeeping(db, now))) return;
  const jobs: [string, () => Promise<unknown>][] = [["renovar o acesso", () => refreshTokenIfDue(db, now)]];
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const remove = (url: string) => del(url);
    jobs.push(["apagar vídeos antigos", () => cleanupVideos(db, now, remove)], ["apagar vídeos soltos", () => removeOrphans(db, now, storedVideos, remove)]);
  }
  for (const [name, job] of jobs) await job().catch((e) => console.error(`Falha ao ${name}:`, e instanceof Error ? e.message : e));
}
