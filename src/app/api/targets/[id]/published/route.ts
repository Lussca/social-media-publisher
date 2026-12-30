import { getDb } from "@/lib/db";
import { handle } from "@/lib/http";
import { markPublished } from "@/lib/posts/repo";

export const POST = (_req: Request, { params }: { params: Promise<{ id: string }> }) =>
  handle(async () => {
    await markPublished(await getDb(), (await params).id, new Date());
    return Response.json({ ok: true });
  });
