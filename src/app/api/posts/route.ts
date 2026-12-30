import { getDb } from "@/lib/db";
import { badRequest, handle, readJson } from "@/lib/http";
import { savePost } from "@/lib/posts/repo";
import type { PostInput } from "@/lib/posts/types";
import { cleanInput, validatePost } from "@/lib/posts/validate";

export const POST = (req: Request) =>
  handle(async () => {
    const input = (await readJson(req)) as PostInput;
    const issues = validatePost(input, new Date());
    if (issues.length) return badRequest(issues);
    return Response.json({ post: await savePost(await getDb(), cleanInput(input)) }, { status: 201 });
  });
