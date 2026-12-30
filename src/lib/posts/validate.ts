import { z } from "zod";
import { LIMITS, VIDEO_TYPES, type Issue, type PostInput } from "./types";

const caption = z.object({ caption: z.string().max(LIMITS.caption, `Use até ${LIMITS.caption} caracteres.`).optional() });
const youtube = z.object({
  title: z.string({ error: "Escreva o título do YouTube." }).trim().min(1, "Escreva o título do YouTube.").max(LIMITS.ytTitle, `Use até ${LIMITS.ytTitle} caracteres.`),
  description: z.string().max(LIMITS.ytDescription, `Use até ${LIMITS.ytDescription} caracteres.`).optional(),
  tags: z.array(z.string()).refine((t) => t.join(",").length <= LIMITS.ytTags, `As tags somam mais de ${LIMITS.ytTags} caracteres.`).optional(),
});

function isBlobUrl(u: string): boolean {
  try {
    const x = new URL(u);
    return x.protocol === "https:" && x.hostname.endsWith(".public.blob.vercel-storage.com");
  } catch {
    return false;
  }
}

const schema = z.object({
  title: z.string({ error: "Dê um nome à postagem." }).trim().min(1, "Dê um nome à postagem.").max(LIMITS.postTitle, `Use até ${LIMITS.postTitle} caracteres.`),
  scheduledAt: z.string({ error: "Escolha data e hora." }).refine((s) => !Number.isNaN(Date.parse(s)), "Escolha data e hora."),
  videoUrl: z.string().refine(isBlobUrl, "Envie o vídeo pelo painel.").optional(),
  videoType: z.string().refine((t) => VIDEO_TYPES.includes(t), "Use um vídeo MP4 ou MOV.").optional(),
  targets: z.object({ instagram: caption.optional(), youtube: youtube.optional(), tiktok: caption.optional() }),
});

export function validatePost(input: PostInput, now: Date): Issue[] {
  const r = schema.safeParse(input);
  const issues: Issue[] = r.success
    ? []
    : r.error.issues.map((i) => {
        const p = i.path.map(String);
        return { field: (p[0] === "targets" ? p.slice(1, 3) : p.slice(0, 1)).join(".") || p[0] || "form", message: i.message };
      });
  if (!input || typeof input !== "object") return issues;
  const t = input.targets;
  if (t && typeof t === "object" && !t.instagram && !t.youtube && !t.tiktok) issues.push({ field: "targets", message: "Marque ao menos uma rede." });
  if (t?.instagram && !input.videoUrl) issues.push({ field: "videoUrl", message: "O Instagram precisa do vídeo aqui no painel." });
  const ig = t?.instagram?.caption;
  if (typeof ig === "string") {
    if ((ig.match(/#[\p{L}\p{N}_]+/gu)?.length ?? 0) > 30) issues.push({ field: "instagram.caption", message: "O Instagram aceita até 30 hashtags." });
    else if ((ig.match(/(?<![\w.])@[\w.]+/g)?.length ?? 0) > 20) issues.push({ field: "instagram.caption", message: "O Instagram aceita até 20 menções com @." });
  }
  if (Date.parse(input.scheduledAt) > now.getTime() + 2 * 366 * 86_400_000) issues.push({ field: "scheduledAt", message: "Confira o ano: essa data está longe demais." });
  if (Date.parse(input.scheduledAt) <= now.getTime()) issues.push({ field: "scheduledAt", message: "Esse horário já passou." });
  return issues;
}

/** Devolve só os campos conhecidos; chamar depois de validatePost. */
export const cleanInput = (input: PostInput): PostInput => {
  const p = schema.parse(input);
  return { ...p, scheduledAt: new Date(p.scheduledAt).toISOString() };
};
