import { del } from "@vercel/blob";

/** Apaga o vídeo sem interromper quem chamou: sobra de arquivo não pode impedir salvar ou excluir. */
export async function discardVideo(url: string | undefined): Promise<void> {
  if (!url || !process.env.BLOB_READ_WRITE_TOKEN) return;
  try {
    await del(url);
  } catch (e) {
    console.error("Não foi possível apagar o vídeo", e);
  }
}
