import { getDb } from "@/lib/db";
import { badRequest, handle, readJson } from "@/lib/http";
import { deletePost, getPost, NotFoundError, savePost } from "@/lib/posts/repo";
import type { PostInput } from "@/lib/posts/types";
import { cleanInput, validatePost } from "@/lib/posts/validate";
import { discardVideo, missingVideo } from "@/lib/video";

type Ctx = { params: Promise<{ id: string }> };

export const PUT = (req: Request, { params }: Ctx) =>
  handle(async () => {
    const { id } = await params;
    const db = await getDb();
    const old = await getPost(db, id);
    if (!old) throw new NotFoundError();
    const input = (await readJson(req)) as PostInput & { version?: unknown };
    let issues = validatePost(input, new Date());
    // Postagem atrasada só com redes assistidas pode ter o texto corrigido sem mudar a data.
    const sameDate = Date.parse(input?.scheduledAt) === Date.parse(old.scheduledAt);
    if (sameDate && !input.targets?.instagram) issues = issues.filter((i) => i.field !== "scheduledAt");
    if (!issues.length) issues = await missingVideo(input.videoUrl);
    if (issues.length) return badRequest(issues);
    const post = await savePost(db, cleanInput(input), id, typeof input.version === "string" ? input.version : undefined);
    if (old.videoUrl !== post.videoUrl) await discardVideo(db, old.videoUrl);
    return Response.json({ post });
  });

export const DELETE = (_req: Request, { params }: Ctx) =>
  handle(async () => {
    const { id } = await params;
    const db = await getDb();
    const old = await getPost(db, id);
    await deletePost(db, id);
    await discardVideo(db, old?.videoUrl);
    return Response.json({ ok: true });
  });
