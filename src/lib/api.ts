import type { Issue } from "./posts/types";

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: string; issues: Issue[] };

export async function api<T>(method: string, url: string, body?: unknown): Promise<ApiResult<T>> {
  try {
    const r = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    const j = await r.json();
    return r.ok ? { ok: true, data: j } : { ok: false, error: j.error ?? "Algo deu errado.", issues: j.issues ?? [] };
  } catch {
    return { ok: false, error: "Sem conexão com o painel. Tente de novo.", issues: [] };
  }
}
