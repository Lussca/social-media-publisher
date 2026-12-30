import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { handle, readJson } from "@/lib/http";
import { VIDEO_MAX_BYTES, VIDEO_TYPES } from "@/lib/posts/types";
import { isValidSession, SESSION_COOKIE } from "@/lib/session";

const cookieOf = (req: Request) =>
  req.headers.get("cookie")?.split(/;\s*/).find((c) => c.startsWith(`${SESSION_COOKIE}=`))?.slice(SESSION_COOKIE.length + 1);

/** Autoriza o navegador a enviar o vídeo direto ao armazenamento. */
export const POST = (req: Request) =>
  handle(async () => {
    if (!(await isValidSession(cookieOf(req), new Date()))) return Response.json({ error: "Entre de novo com o PIN." }, { status: 401 });
    if (!process.env.BLOB_READ_WRITE_TOKEN)
      return Response.json({ error: "O armazenamento de vídeos ainda não foi configurado." }, { status: 503 });
    const body = (await readJson(req)) as HandleUploadBody | null;
    if (body?.type !== "blob.generate-client-token") return Response.json({ error: "Pedido inválido." }, { status: 400 });
    const json = await handleUpload({
      body, request: req,
      onBeforeGenerateToken: async () => ({ allowedContentTypes: VIDEO_TYPES, maximumSizeInBytes: VIDEO_MAX_BYTES, addRandomSuffix: true }),
    });
    return Response.json(json);
  });
