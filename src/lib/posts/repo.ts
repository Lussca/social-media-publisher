import type { Client, Row, Transaction } from "@libsql/client";
import { isLocked, NETWORKS, type Network, type Post, type PostInput, type Target, type TargetStatus } from "./types";

export class PostLockedError extends Error {
  constructor() { super("O Instagram já começou a publicar esta postagem, então ela não pode mais ser alterada."); }
}
export class StaleError extends Error {
  constructor() { super("Esta postagem foi alterada em outra aba. Volte ao calendário e abra de novo."); }
}
export class NotFoundError extends Error {
  constructor() { super("Postagem não encontrada."); }
}
export class InvalidTransitionError extends Error {
  constructor() { super("Esta rede mudou de situação. Atualize a página."); }
}

type Reader = Pick<Client, "execute"> | Transaction;
const opt = (v: unknown) => (v == null ? undefined : String(v));

function toTarget(r: Row): Target {
  return {
    id: String(r.id), postId: String(r.post_id), network: r.network as Network, status: r.status as TargetStatus,
    fields: JSON.parse(String(r.fields_json)), containerId: opt(r.container_id), containerCreatedAt: opt(r.container_created_at),
    externalId: opt(r.external_id), error: opt(r.error), publishedAt: opt(r.published_at),
  };
}
function toPost(r: Row, targets: Row[]): Post {
  return {
    id: String(r.id), title: String(r.title), scheduledAt: String(r.scheduled_at), videoUrl: opt(r.video_url), videoType: opt(r.video_type), version: String(r.updated_at),
    targets: targets.filter((t) => t.post_id === r.id).map(toTarget).sort((a, b) => NETWORKS.indexOf(a.network) - NETWORKS.indexOf(b.network)),
  };
}

export async function getPost(db: Reader, id: string): Promise<Post | null> {
  const p = await db.execute({ sql: "SELECT * FROM posts WHERE id=?", args: [id] });
  if (!p.rows.length) return null;
  const t = await db.execute({ sql: "SELECT * FROM targets WHERE post_id=?", args: [id] });
  return toPost(p.rows[0], t.rows);
}

export async function listPosts(db: Client, fromUtc: string, toUtc: string): Promise<Post[]> {
  const args = [fromUtc, toUtc];
  const [p, t] = await db.batch([
    { sql: "SELECT * FROM posts WHERE scheduled_at>=? AND scheduled_at<? ORDER BY scheduled_at, created_at", args },
    { sql: "SELECT t.* FROM targets t JOIN posts p ON p.id=t.post_id WHERE p.scheduled_at>=? AND p.scheduled_at<?", args },
  ], "read");
  return p.rows.map((r) => toPost(r, t.rows));
}

/** Executa fn numa transação de escrita; qualquer erro desfaz tudo. */
async function inTx<T>(db: Client, fn: (tx: Transaction) => Promise<T>): Promise<T> {
  const tx = await db.transaction("write");
  try {
    const r = await fn(tx);
    await tx.commit();
    return r;
  } finally {
    tx.close();
  }
}

async function editable(tx: Transaction, id: string): Promise<Post> {
  const p = await getPost(tx, id);
  if (!p) throw new NotFoundError();
  if (isLocked(p)) throw new PostLockedError();
  return p;
}

/** Com um id que ainda não existe, cria com ele: repetir o mesmo envio não duplica a postagem. */
export async function savePost(db: Client, input: PostInput, id?: string, version?: string): Promise<Post> {
  return inTx(db, async (tx) => {
    const old = id && (await getPost(tx, id)) ? await editable(tx, id) : null;
    if (old && version && version !== old.version) throw new StaleError();
    const postId = id ?? crypto.randomUUID();
    const ts = new Date().toISOString();
    await tx.execute({
      sql: `INSERT INTO posts(id,title,scheduled_at,video_url,video_type,created_at,updated_at) VALUES(?,?,?,?,?,?,?)
            ON CONFLICT(id) DO UPDATE SET title=excluded.title, scheduled_at=excluded.scheduled_at,
              video_url=excluded.video_url, video_type=excluded.video_type, updated_at=excluded.updated_at`,
      args: [postId, input.title, input.scheduledAt, input.videoUrl ?? null, input.videoType ?? null, ts, ts],
    });
    for (const network of NETWORKS) {
      const fields = input.targets[network];
      const prev = old?.targets.find((t) => t.network === network);
      if (!fields) {
        if (prev && prev.status !== "published") await tx.execute({ sql: "DELETE FROM targets WHERE id=?", args: [prev.id] });
      } else if (prev) {
        const keep = prev.status === "todo" || prev.status === "published";
        await tx.execute({
          sql: `UPDATE targets SET fields_json=?, status=?, error=NULL, container_id=NULL, container_created_at=NULL, locked_until=NULL, due_at=NULL WHERE id=?`,
          args: [JSON.stringify(fields), keep ? prev.status : "draft", prev.id],
        });
      } else {
        await tx.execute({
          sql: "INSERT INTO targets(id,post_id,network,status,fields_json) VALUES(?,?,?,'draft',?)",
          args: [crypto.randomUUID(), postId, network, JSON.stringify(fields)],
        });
      }
    }
    return (await getPost(tx, postId))!;
  });
}

export async function confirmPost(db: Client, id: string): Promise<Post> {
  await db.execute({
    sql: "UPDATE targets SET status=CASE network WHEN 'instagram' THEN 'scheduled' ELSE 'todo' END WHERE post_id=? AND status='draft'",
    args: [id],
  });
  const p = await getPost(db, id);
  if (!p) throw new NotFoundError();
  return p;
}

export async function deletePost(db: Client, id: string): Promise<void> {
  await inTx(db, async (tx) => {
    await editable(tx, id);
    await tx.execute({ sql: "DELETE FROM targets WHERE post_id=?", args: [id] });
    await tx.execute({ sql: "DELETE FROM posts WHERE id=?", args: [id] });
  });
}

export async function markPublished(db: Client, targetId: string, now: Date): Promise<void> {
  const r = await db.execute({
    sql: "UPDATE targets SET status='published', published_at=?, error=NULL WHERE id=? AND status IN ('todo','needs_check')",
    args: [now.toISOString(), targetId],
  });
  if (!r.rowsAffected) throw new InvalidTransitionError();
}

/** Volta para a fila de publicação, valendo a partir de agora. */
export async function retryTarget(db: Client, targetId: string, now: Date): Promise<void> {
  const r = await db.execute({
    sql: `UPDATE targets SET status='scheduled', container_id=NULL, container_created_at=NULL, error=NULL, locked_until=NULL, due_at=?
          WHERE id=? AND status IN ('failed','needs_check')`,
    args: [now.toISOString(), targetId],
  });
  if (!r.rowsAffected) throw new InvalidTransitionError();
}
