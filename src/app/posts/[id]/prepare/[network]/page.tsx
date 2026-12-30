import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/ActionButton";
import { CopyField } from "@/components/CopyField";
import { assistedView } from "@/lib/assisted";
import { getDb } from "@/lib/db";
import { getPost } from "@/lib/posts/repo";
import { formatDay, utcToLocal } from "@/lib/posts/time";
import { NETWORK_NAMES } from "@/lib/posts/types";

export default async function Prepare({ params }: { params: Promise<{ id: string; network: string }> }) {
  const { id, network } = await params;
  if (network !== "youtube" && network !== "tiktok") notFound();
  const post = await getPost(await getDb(), id);
  const target = post?.targets.find((t) => t.network === network);
  if (!post || !target) notFound();
  const view = assistedView(post, network);
  const site = network === "youtube" ? "YouTube Studio" : "TikTok";
  const back = `/?m=${utcToLocal(post.scheduledAt).date.slice(0, 7)}`;
  return (
    <main className="shell narrow">
      <Link href={back}>Voltar ao calendário</Link>
      <div>
        <h1>{NETWORK_NAMES[network]}: {post.title}</h1>
        <p className="muted">Planejado para {formatDay(post.scheduledAt)} às {utcToLocal(post.scheduledAt).time}</p>
      </div>
      <ol className="steps">
        <li>Abra o {site} e envie o vídeo.</li>
        <li>Copie e cole os textos abaixo.</li>
        <li>Publique ou agende por lá e volte aqui para marcar.</li>
      </ol>
      <div className="row">
        <a className="btn primary" href={view.openUrl} target="_blank" rel="noreferrer">Abrir {site}</a>
        {post.videoUrl && <a className="btn" href={`${post.videoUrl}?download=1`}>Baixar vídeo</a>}
      </div>
      <div className="panel stack">{view.fields.map((f) => <CopyField key={f.label} {...f} />)}</div>
      {target.status === "todo" && <ActionButton method="POST" url={`/api/targets/${target.id}/published`} label="Marcar como publicado" goTo={back} />}
      {target.status === "published" && <p className="st-published">Já marcado como publicado.</p>}
      {target.status === "draft" && <p className="muted">Ainda é rascunho. <Link href={`/posts/${id}/edit`}>Confirme o agendamento</Link> para poder marcar como publicado.</p>}
    </main>
  );
}
