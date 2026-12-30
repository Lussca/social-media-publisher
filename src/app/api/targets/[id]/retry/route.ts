import { getDb } from "@/lib/db";
import { handle } from "@/lib/http";
import { retryTarget } from "@/lib/posts/repo";

export const POST = (_req: Request, { params }: { params: Promise<{ id: string }> }) =>
  handle(async () => {
    await retryTarget(await getDb(), (await params).id, new Date());
    return Response.json({ ok: true });
  });
