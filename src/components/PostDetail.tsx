"use client";
import { Check, Download, ExternalLink, Pencil, RotateCw, Trash2, X } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { assistedView } from "@/lib/assisted";
import { needsHelp, statusLabel } from "@/lib/calendar";
import { formatDay, utcToLocal } from "@/lib/posts/time";
import { isLocked, type Post } from "@/lib/posts/types";
import { ActionButton } from "./ActionButton";
import { CopyField } from "./CopyField";
import { Tabs } from "./Tabs";

export function PostDetail({ post, now, onClose }: { post: Post; now: Date; onClose: () => void }) {
  const [network, setNetwork] = useState((post.targets.find(needsHelp) ?? post.targets.find((t) => t.status === "todo") ?? post.targets[0]).network);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), []);
  const target = post.targets.find((t) => t.network === network) ?? post.targets[0];
  const view = target.network === "instagram" ? null : assistedView(post, target.network);
  const status = statusLabel(post, target, now);
  const draft = post.targets.some((t) => t.status === "draft");
  const site = target.network === "youtube" ? "YouTube Studio" : "TikTok";
  return (
    <motion.article className="card detail" aria-label={post.title}
      initial={{ x: -36, rotate: -1.5, opacity: 0 }} animate={{ x: 0, rotate: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 420, damping: 34 }}>
      <header>
        <div className="tools">
          {!isLocked(post) && (
            <>
              <Link className="btn quiet" href={`/posts/${post.id}/edit`}><Pencil size={18} aria-hidden />{draft ? "Continuar e agendar" : "Editar"}</Link>
              <ActionButton method="DELETE" url={`/api/posts/${post.id}`} label="Excluir" className="btn quiet icon del" onDone={onClose}
                confirm={`Excluir "${post.title}" do painel? Isso não apaga nada que já saiu nas redes.`}><Trash2 size={18} aria-hidden /></ActionButton>
            </>
          )}
          <button type="button" className="btn quiet icon" onClick={onClose} aria-label="Fechar"><X size={20} aria-hidden /></button>
        </div>
        <h2 ref={title} tabIndex={-1} style={{ outline: "none" }}>{post.title}</h2>
        <p className="dim">{formatDay(post.scheduledAt)} às {utcToLocal(post.scheduledAt).time}</p>
      </header>
      <Tabs networks={post.targets.map((t) => t.network)} value={target.network} onChange={setNetwork} panelId="detalhe"
        flag={(n) => post.targets.find((t) => t.network === n)?.status === "published" && <Check size={16} strokeWidth={3} color="var(--good)" aria-label="publicado" />} />
      <motion.div key={target.id} id="detalhe" role="tabpanel" aria-labelledby={`detalhe-${target.network}`} className="body" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.15 }}>
        {target.error && <p className="bad">{target.error}</p>}
        {(view?.fields ?? [{ label: "Legenda", value: target.fields.caption ?? "" }]).map((f) => <CopyField key={f.label} {...f} />)}
        {post.videoUrl && <a className="btn" href={`${post.videoUrl}?download=1`}><Download size={18} aria-hidden />Baixar vídeo</a>}
      </motion.div>
      <footer>
        {target.status === "todo" && view ? (
          <>
            <a className="btn go" href={view.openUrl} target="_blank" rel="noreferrer"><ExternalLink size={18} aria-hidden />Abrir {site}</a>
            <ActionButton key={target.id} method="POST" url={`/api/targets/${target.id}/published`}><Check size={18} aria-hidden />Marcar como publicado</ActionButton>
          </>
        ) : target.status === "failed" ? (
          <ActionButton method="POST" url={`/api/targets/${target.id}/retry`} className="btn go"><RotateCw size={18} aria-hidden />Tentar de novo agora</ActionButton>
        ) : target.status === "needs_check" ? (
          <>
            <p className="state">Abra o Instagram e veja se o Reel saiu.</p>
            <ActionButton method="POST" url={`/api/targets/${target.id}/published`} className="btn go"><Check size={18} aria-hidden />Saiu</ActionButton>
            <ActionButton method="POST" url={`/api/targets/${target.id}/retry`} confirm="Tem certeza de que o Reel não saiu? Se ele já estiver no perfil, vai aparecer duas vezes."><RotateCw size={18} aria-hidden />Não saiu, tentar de novo</ActionButton>
          </>
        ) : (
          <p className="state">{target.status === "draft" ? "Rascunho. Continue para agendar." : status.text[0].toUpperCase() + status.text.slice(1)}</p>
        )}
      </footer>
    </motion.article>
  );
}
