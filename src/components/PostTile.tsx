import { Check } from "lucide-react";
import { daySummary, isLate, needsHelp, statusLabel } from "@/lib/calendar";
import { formatDay, utcToLocal } from "@/lib/posts/time";
import { NETWORK_NAMES, type Post } from "@/lib/posts/types";
import { NetworkIcon } from "./NetworkIcon";

type Props = { post: Post; now: Date; selected: boolean; onSelect: () => void; withDay?: boolean };

export function PostTile({ post, now, selected, onSelect, withDay }: Props) {
  const s = daySummary(post, now);
  const kind = s.late ? "is-late" : s.text === "Rascunho" ? "is-draft" : s.text === "Tudo publicado" ? "is-done" : "";
  const time = utcToLocal(post.scheduledAt).time;
  return (
    <button type="button" className={`card tile ${kind}`} aria-pressed={selected} onClick={onSelect}>
      <span className="when">{withDay ? `${formatDay(post.scheduledAt)}, ${time}` : time}{kind === "is-draft" && " rascunho"}{withDay && s.late && <span className="bad">{post.targets.some(needsHelp) ? " resolver" : " atrasada"}</span>}</span>
      <b>{post.title}</b>
      <span className="nets">
        {post.targets.map((t) => (
          <span key={t.id} className={`net ${isLate(post, t, now) ? "late" : t.status}`} title={`${NETWORK_NAMES[t.network]}: ${statusLabel(post, t, now).text}`}>
            <NetworkIcon network={t.network} size={17} />
            {t.status === "published" && <Check size={14} strokeWidth={3} aria-hidden />}
            <span className="sr">{NETWORK_NAMES[t.network]}: {statusLabel(post, t, now).text}</span>
          </span>
        ))}
      </span>
    </button>
  );
}
