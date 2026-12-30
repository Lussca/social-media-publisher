import type { Client } from "@libsql/client";
import { BlobNotFoundError, del, head } from "@vercel/blob";
import type { Issue } from "./posts/types";

/** Apaga o vídeo se nenhuma postagem usa mais. Falhar aqui não pode impedir salvar ou excluir. */
export async function discardVideo(db: Client, url: string | undefined): Promise<void> {
  if (!url || !process.env.BLOB_READ_WRITE_TOKEN) return;
  try {
    const used = await db.execute({ sql: "SELECT 1 FROM posts WHERE video_url=? LIMIT 1", args: [url] });
    if (!used.rows.length) await del(url);
  } catch (e) {
    console.error("Não foi possível apagar o vídeo:", e instanceof Error ? e.message : e);
  }
}

/** Avisa se o vídeo já foi apagado, por exemplo num formulário deixado aberto por mais de um dia. */
export async function missingVideo(url: string | undefined): Promise<Issue[]> {
  if (!url || !process.env.BLOB_READ_WRITE_TOKEN) return [];
  try {
    await head(url);
    return [];
  } catch (e) {
    return e instanceof BlobNotFoundError ? [{ field: "videoUrl", message: "O vídeo não está mais no painel. Remova e envie de novo." }] : [];
  }
}
