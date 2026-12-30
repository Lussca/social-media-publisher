const HOST = "https://graph.instagram.com";
const VERSION = "v26.0";

/**
 * auth: precisa reconectar. rejected: recusado, repetir igual não adianta. not_ready: ainda processando, nada publicado.
 * temporary: instabilidade. unknown: sem resposta clara, então pode ter acontecido ou não.
 */
export type ErrorKind = "auth" | "rejected" | "not_ready" | "temporary" | "unknown";
export class InstagramError extends Error {
  constructor(readonly kind: ErrorKind, message: string) { super(message); }
}

type ApiError = { code?: number; error_subcode?: number; message?: string; error_user_msg?: string; is_transient?: boolean };

const KNOWN: Record<number, string> = {
  2207026: "O Instagram não aceita o formato deste vídeo. Exporte em MP4 (H.264 e áudio AAC) e envie de novo.",
  2207042: "A conta chegou ao limite diário de posts automáticos. Tente de novo amanhã.",
  2207051: "O Instagram bloqueou a ação por suspeita de spam. Espere um pouco antes de tentar de novo.",
};
/** Procura um código conhecido no texto e devolve a explicação em português. */
export const explain = (text = "") => KNOWN[Number(/22\d{5}/.exec(text)?.[0])];

function toError(status: number, e: ApiError, hide: (s: string) => string): InstagramError {
  const { code = 0, error_subcode: sub } = e;
  const text = KNOWN[sub ?? 0] ?? `O Instagram recusou: ${hide(e.error_user_msg ?? e.message ?? `erro ${code || status}`)}`;
  if (code === 190 || code === 102 || code === 10 || (code >= 200 && code < 300)) return new InstagramError("auth", text);
  if (sub === 2207027) return new InstagramError("not_ready", text);
  if (sub && KNOWN[sub]) return new InstagramError("rejected", text);
  if (e.is_transient || status === 429 || status >= 500 || [-1, -2, 1, 2, 4, 17, 32, 341, 613].includes(code)) return new InstagramError("temporary", text);
  return new InstagramError("rejected", text);
}

export type ContainerStatus = { code: string; detail?: string };
export type InstagramClient = ReturnType<typeof createInstagramClient>;

export function createInstagramClient(token: string, fetchFn: typeof fetch = fetch) {
  const hide = (s: string) => s.replaceAll(token, "***");

  async function call(method: "GET" | "POST", path: string, params: Record<string, string>, timeout = 20_000): Promise<Record<string, unknown>> {
    const q = new URLSearchParams({ ...params, access_token: token });
    let status: number, body: Record<string, unknown> | null;
    try {
      const r = await fetchFn(method === "GET" ? `${HOST}${path}?${q}` : `${HOST}${path}`, {
        method, body: method === "POST" ? q : undefined, signal: AbortSignal.timeout(timeout),
      });
      status = r.status;
      body = await r.json().catch(() => null);
    } catch {
      // O erro original pode trazer o endereço com o token, então não é repassado.
      throw new InstagramError("unknown", "Sem resposta do Instagram.");
    }
    if (body?.error) throw toError(status, body.error as ApiError, hide);
    if (status >= 400 || !body) throw new InstagramError(status >= 500 ? "temporary" : "unknown", `O Instagram respondeu ${status} sem explicar.`);
    return body;
  }
  function idOf(body: Record<string, unknown>): string {
    if (!body.id) throw new InstagramError("unknown", "Resposta inesperada do Instagram.");
    return String(body.id);
  }

  return {
    async me(): Promise<{ id: string; username: string }> {
      const b = await call("GET", `/${VERSION}/me`, { fields: "user_id,username" });
      const m = (Array.isArray(b.data) ? b.data[0] : b) as { user_id?: unknown; username?: unknown } | undefined;
      if (!m?.user_id) throw new InstagramError("unknown", "O Instagram não informou qual é a conta.");
      return { id: String(m.user_id), username: String(m.username ?? "") };
    },
    createReel: async (igId: string, videoUrl: string, caption: string) =>
      idOf(await call("POST", `/${VERSION}/${igId}/media`, { media_type: "REELS", video_url: videoUrl, caption })),
    async containerStatus(id: string): Promise<ContainerStatus> {
      const b = await call("GET", `/${VERSION}/${id}`, { fields: "status_code,status" });
      return { code: String(b.status_code), ...(b.status ? { detail: hide(String(b.status)) } : {}) };
    },
    publish: async (igId: string, containerId: string) =>
      idOf(await call("POST", `/${VERSION}/${igId}/media_publish`, { creation_id: containerId }, 45_000)),
    async refresh(): Promise<string> {
      const b = await call("GET", "/refresh_access_token", { grant_type: "ig_refresh_token" });
      if (!b.access_token) throw new InstagramError("unknown", "O Instagram não devolveu o novo acesso.");
      return String(b.access_token);
    },
  };
}
