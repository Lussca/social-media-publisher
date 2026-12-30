import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { handle, readJson } from "@/lib/http";
import { VIDEO_MAX_BYTES, VIDEO_TYPES } from "@/lib/posts/types";
import { hasAccess } from "@/lib/access";

/** Autoriza o navegador a enviar o vídeo direto ao armazenamento. */
export const POST = (req: Request) =>
  handle(async () => {
    if (!(await hasAccess(req))) return Response.json({ error: "Sua sessão terminou. Entre de novo." }, { status: 401 });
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
