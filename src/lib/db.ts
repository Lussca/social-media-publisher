import { createClient, type Client } from "@libsql/client";

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS posts (
    id TEXT PRIMARY KEY, title TEXT NOT NULL, scheduled_at TEXT NOT NULL,
    video_url TEXT, video_type TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS targets (
    id TEXT PRIMARY KEY, post_id TEXT NOT NULL, network TEXT NOT NULL, status TEXT NOT NULL,
    fields_json TEXT NOT NULL, container_id TEXT, container_created_at TEXT, external_id TEXT,
    error TEXT, locked_until TEXT, published_at TEXT, due_at TEXT, UNIQUE(post_id, network))`,
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS posts_scheduled ON posts(scheduled_at)`,
];

export async function migrate(db: Client): Promise<void> {
  await db.batch(SCHEMA, "write");
  // Bancos criados antes da publicação automática não têm esta coluna.
  const { rows } = await db.execute("SELECT 1 FROM pragma_table_info('targets') WHERE name='due_at'");
  if (!rows.length) {
    await db.execute("ALTER TABLE targets ADD COLUMN due_at TEXT").catch((e) => {
      if (!/duplicate column/i.test(String(e))) throw e;
    });
  }
}

let ready: Promise<Client> | undefined;

/** Conexão única por processo, com as tabelas já criadas. */
export function getDb(): Promise<Client> {
  ready ??= connect().catch((e) => {
    ready = undefined;
    throw e;
  });
  return ready;
}

async function connect(): Promise<Client> {
  const url = process.env.TURSO_DATABASE_URL ?? (process.env.NODE_ENV === "production" ? undefined : "file:local.db");
  if (!url) throw new Error("Falta configurar TURSO_DATABASE_URL.");
  const db = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });
  await migrate(db);
  return db;
}
