import { InvalidTransitionError, NotFoundError, PostLockedError, StaleError } from "./posts/repo";
import type { Issue } from "./posts/types";

export const badRequest = (issues: Issue[]) => Response.json({ error: "Confira os campos marcados.", issues }, { status: 400 });

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return null;
  }
}

/** Converte os erros conhecidos em respostas; o resto vira 500 sem detalhes. */
export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof NotFoundError) return Response.json({ error: e.message }, { status: 404 });
    if (e instanceof PostLockedError || e instanceof StaleError || e instanceof InvalidTransitionError) return Response.json({ error: e.message }, { status: 409 });
    console.error(e);
    return Response.json({ error: "Algo deu errado no painel. Tente de novo." }, { status: 500 });
  }
}
