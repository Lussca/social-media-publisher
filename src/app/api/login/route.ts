import { cookies } from "next/headers";
import { createSession, SESSION_COOKIE, SESSION_DAYS, verifyPin } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { handle, readJson } from "@/lib/http";

export const POST = (req: Request) =>
  handle(async () => {
    const pin = String(((await readJson(req)) as { pin?: unknown } | null)?.pin ?? "");
    const now = new Date();
    const r = await verifyPin(await getDb(), pin, now);
    if (r === "locked") return Response.json({ error: "Muitas tentativas. Espere 15 minutos." }, { status: 429 });
    if (r === "wrong") return Response.json({ error: "PIN incorreto." }, { status: 401 });
    (await cookies()).set(SESSION_COOKIE, await createSession(now), {
      httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: SESSION_DAYS * 86_400,
    });
    return Response.json({ ok: true });
  });
