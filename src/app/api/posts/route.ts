import { getDb } from "@/lib/db";
import { badRequest, handle, readJson } from "@/lib/http";
import { savePost } from "@/lib/posts/repo";
import type { PostInput } from "@/lib/posts/types";
import { missingVideo } from "@/lib/video";
import { cleanInput, validatePost } from "@/lib/posts/validate";

export const POST = (req: Request) =>
  handle(async () => {
    const input = (await readJson(req)) as PostInput & { id?: unknown };
    const issues = validatePost(input, new Date());
    if (input?.id !== undefined && !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(String(input.id))) issues.push({ field: "form", message: "Pedido inválido." });
    if (!issues.length) issues.push(...(await missingVideo(input.videoUrl)));
    if (issues.length) return badRequest(issues);
    return Response.json({ post: await savePost(await getDb(), cleanInput(input), input.id as string | undefined) }, { status: 201 });
  });
