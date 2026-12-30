import { getDb } from "@/lib/db";
import { badRequest, handle } from "@/lib/http";
import { missingVideo } from "@/lib/video";
import { confirmPost, getPost, NotFoundError } from "@/lib/posts/repo";

export const POST = (_req: Request, { params }: { params: Promise<{ id: string }> }) =>
  handle(async () => {
    const { id } = await params;
    const db = await getDb();
    const post = await getPost(db, id);
    if (!post) throw new NotFoundError();
    const drafts = post.targets.some((t) => t.status === "draft");
    if (drafts && Date.parse(post.scheduledAt) <= Date.now())
      return badRequest([{ field: "scheduledAt", message: "Esse horário já passou. Escolha outro." }]);
    const missing = drafts ? await missingVideo(post.videoUrl) : [];
    if (missing.length) return badRequest(missing);
    return Response.json({ post: await confirmPost(db, id) });
  });
