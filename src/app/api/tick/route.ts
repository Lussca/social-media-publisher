import { createHash, timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import { housekeeping, recordTick } from "@/lib/cleanup";
import { getDb } from "@/lib/db";
import { runTick } from "@/lib/publisher";
import { cronSecret } from "@/lib/secrets";

export const maxDuration = 120;

const hash = (s: string) => createHash("sha256").update(s).digest();

/** Chamado a cada minuto pelo agendador. Responde na hora e trabalha em seguida, porque o agendador espera pouco. */
export async function POST(req: Request) {
  const secret = cronSecret();
  if (!secret || !timingSafeEqual(hash(req.headers.get("authorization") ?? ""), hash(`Bearer ${secret}`)))
    return Response.json({ error: "Não autorizado." }, { status: 401 });
  const db = await getDb();
  await recordTick(db, new Date());
  after(async () => {
    try {
      await runTick(db, new Date());
      await housekeeping(db, new Date());
    } catch (e) {
      console.error("Falha no agendador:", e instanceof Error ? e.message : e);
    }
  });
  return Response.json({ ok: true }, { status: 202 });
}
