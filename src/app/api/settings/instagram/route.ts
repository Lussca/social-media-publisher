import { getDb } from "@/lib/db";
import { handle, readJson } from "@/lib/http";
import { InstagramError } from "@/lib/instagram/client";
import { canStoreToken, disconnect, saveToken } from "@/lib/instagram/token";

export const POST = (req: Request) =>
  handle(async () => {
    if (!canStoreToken()) return Response.json({ error: "A conexão ainda não foi configurada neste endereço." }, { status: 503 });
    const token = String(((await readJson(req)) as { token?: unknown } | null)?.token ?? "").trim();
    if (!/^\S{20,1000}$/.test(token)) return Response.json({ error: "Cole o token inteiro, sem espaços." }, { status: 400 });
    try {
      return Response.json(await saveToken(await getDb(), token, new Date()));
    } catch (e) {
      if (!(e instanceof InstagramError)) throw e;
      const error = e.kind === "auth" ? "O Instagram não aceitou este token. Gere outro e cole de novo." : e.message;
      return Response.json({ error }, { status: 400 });
    }
  });

export const DELETE = () =>
  handle(async () => {
    await disconnect(await getDb());
    return Response.json({ ok: true });
  });
