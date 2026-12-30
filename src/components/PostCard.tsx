import Link from "next/link";
import { statusLabel } from "@/lib/calendar";
import { formatDay, utcToLocal } from "@/lib/posts/time";
import { isLocked, NETWORK_NAMES, type Post } from "@/lib/posts/types";
import { ActionButton } from "./ActionButton";

export function PostCard({ post, now }: { post: Post; now: Date }) {
  const draft = post.targets.some((t) => t.status === "draft");
  return (
    <article id={`post-${post.id}`} className="panel post">
      <header>
        <div>
          <p className="muted small">{formatDay(post.scheduledAt)} às {utcToLocal(post.scheduledAt).time}</p>
          <h3>{post.title}</h3>
        </div>
        {!isLocked(post) && (
          <div className="row">
            <Link className="btn" href={`/posts/${post.id}/edit`}>{draft ? "Continuar e agendar" : "Editar"}</Link>
            <ActionButton method="DELETE" url={`/api/posts/${post.id}`} label="Excluir" className="btn danger"
              confirm={`Excluir "${post.title}" do painel? Isso não apaga nada que já saiu nas redes.`} />
          </div>
        )}
      </header>
      <ul className="nets">
        {post.targets.map((t) => {
          const s = statusLabel(post, t, now);
          return (
            <li key={t.id}>
              <strong>{NETWORK_NAMES[t.network]}</strong>
              <span className={s.cls}>{s.text}{t.error && <span className="small"> · {t.error}</span>}</span>
              {t.status === "todo" && <Link className="btn" href={`/posts/${post.id}/prepare/${t.network}`}>Preparar</Link>}
            </li>
          );
        })}
      </ul>
    </article>
  );
}
