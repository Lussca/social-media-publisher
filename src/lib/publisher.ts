import type { Client, InValue, Row } from "@libsql/client";
import { createInstagramClient, explain, InstagramError, type InstagramClient } from "./instagram/client";
import { getToken, markLost, TokenUnreadableError } from "./instagram/token";

const MIN = 60_000;
const LOCK_MS = 3 * MIN; // maior que a soma dos tempos limite de uma passada
const PATIENCE_MS = 30 * MIN;
const TOO_LATE_MS = 60 * MIN;
const PER_TICK = 3;

const RECONNECT = "Reconecte o Instagram em Ajustes.";
const kindOf = (e: unknown) => (e instanceof InstagramError ? e.kind : "unknown");
const reason = (e: unknown): string => (kindOf(e) === "auth" ? RECONNECT : e instanceof InstagramError ? e.message : "Erro inesperado no painel.");

/** Avança cada Reel um passo por chamada. Nunca repete a publicação por conta própria. */
export async function runTick(db: Client, now: Date, makeClient: (token: string) => InstagramClient = createInstagramClient): Promise<{ processed: number }> {
  const iso = now.toISOString();
  const { rows } = await db.execute({
    sql: `SELECT t.id, t.status, t.fields_json, t.container_id, t.container_created_at, t.error,
                 COALESCE(t.due_at, p.scheduled_at) AS due, p.video_url
          FROM targets t JOIN posts p ON p.id=t.post_id
          WHERE t.network='instagram' AND (t.locked_until IS NULL OR t.locked_until<?)
            AND (t.status IN ('processing','publishing') OR (t.status='scheduled' AND COALESCE(t.due_at, p.scheduled_at)<=?))
          ORDER BY t.locked_until, due LIMIT ${PER_TICK}`,
    args: [iso, iso],
  });
  if (!rows.length) return { processed: 0 };
  let connection: { token: string; igId: string } | null = null;
  let broken = false;
  try {
    connection = await getToken(db);
  } catch (e) {
    if (!(e instanceof TokenUnreadableError)) throw e; // banco instável: a próxima chamada tenta de novo
    broken = true;
    await markLost(db, now);
  }
  const ig = connection && { api: makeClient(connection.token), id: connection.igId };
  const done = await Promise.all(rows.map((r) =>
    step(db, now, r, ig, broken).catch((e) => { console.error("Falha ao avançar uma postagem:", e instanceof Error ? e.message : e); return true; })));
  return { processed: done.filter(Boolean).length };
}

async function step(db: Client, now: Date, row: Row, ig: { api: InstagramClient; id: string } | null, broken: boolean): Promise<boolean> {
  const id = String(row.id);
  const iso = now.toISOString();
  const lock = new Date(now.getTime() + LOCK_MS).toISOString();
  let status = String(row.status);
  const claim = await db.execute({
    sql: "UPDATE targets SET locked_until=? WHERE id=? AND status=? AND (locked_until IS NULL OR locked_until<?)",
    args: [lock, id, status, iso],
  });
  if (!claim.rowsAffected) return false;

  /** Só grava se a postagem não foi editada nem assumida por outra chamada. */
  async function move(to: string, set: Record<string, InValue> = {}, release = true): Promise<boolean> {
    const cols = Object.keys(set);
    const r = await db.execute({
      sql: `UPDATE targets SET status=?, locked_until=?${cols.map((c) => `, ${c}=?`).join("")} WHERE id=? AND status=? AND locked_until=?`,
      args: [to, release ? iso : lock, ...Object.values(set), id, status, lock],
    });
    if (r.rowsAffected) status = to;
    return r.rowsAffected > 0;
  }
  const wait = () => move(status);
  const failed = (error: string) => move("failed", { error });
  const published = (externalId: string | null) => move("published", { external_id: externalId, published_at: iso, error: null });
  const unsure = () => move("needs_check", { error: "O Instagram não confirmou se o Reel saiu." });

  const container = String(row.container_id ?? "");
  const waited = now.getTime() - Date.parse(String(status === "scheduled" ? row.due : row.container_created_at));

  if (!ig) {
    if (status === "publishing") await unsure();
    else await failed(broken ? RECONNECT : "Conecte o Instagram em Ajustes.");
    return true;
  }

  if (status === "scheduled") {
    if (waited > TOO_LATE_MS) {
      await failed("O painel ficou fora do ar no horário marcado. Tente de novo para publicar agora.");
      return true;
    }
    if (!row.video_url) {
      await failed("O vídeo não está mais no painel. Edite a postagem e envie de novo.");
      return true;
    }
    try {
      const c = await ig.api.createReel(ig.id, String(row.video_url), JSON.parse(String(row.fields_json)).caption ?? "");
      await move("processing", { container_id: c, container_created_at: iso, error: null });
    } catch (e) {
      const k = kindOf(e);
      if (k === "auth") await markLost(db, now);
      if (k === "auth" || k === "rejected" || waited > PATIENCE_MS) await failed(reason(e));
      else await wait();
    }
    return true;
  }

  let state;
  try {
    state = await ig.api.containerStatus(container);
  } catch (e) {
    const k = kindOf(e);
    if (k === "auth") await markLost(db, now);
    if (k !== "auth" && k !== "rejected" && waited <= PATIENCE_MS) await wait();
    else if (status === "publishing") await unsure();
    else await failed(reason(e));
    return true;
  }
  if (state.code === "PUBLISHED") {
    await published(null);
  } else if (status === "publishing") {
    // Recusa anotada na tentativa e o vídeo continua só pronto: não saiu. Sem recusa clara, quem confere é o Lucas.
    if (state.code === "FINISHED" && row.error) await failed(String(row.error));
    else await unsure();
  } else if (state.code === "ERROR" || state.code === "EXPIRED") {
    await failed(explain(state.detail) ?? `O Instagram não conseguiu preparar o vídeo.${state.detail ? ` (${state.detail})` : ""}`);
  } else if (state.code !== "FINISHED") {
    if (waited > PATIENCE_MS) await failed("O Instagram demorou demais para preparar o vídeo.");
    else await wait();
  } else if (await move("publishing", { error: null }, false)) {
    // A partir daqui o Reel pode ter saído: dúvida nunca vira nova publicação.
    try {
      await published(await ig.api.publish(ig.id, container));
    } catch (e) {
      const k = kindOf(e);
      if (k === "not_ready" && waited <= PATIENCE_MS) await move("processing");
      else if (k === "not_ready") await failed(reason(e));
      else {
        // Mesmo uma recusa pode ter publicado: a próxima chamada pergunta ao Instagram antes de liberar nova tentativa.
        if (k === "auth") await markLost(db, now);
        await move("publishing", { error: k === "auth" || k === "rejected" ? reason(e) : null });
      }
    }
  }
  return true;
}
