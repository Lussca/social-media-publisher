import { daySummary, type monthInfo } from "@/lib/calendar";
import { utcToLocal } from "@/lib/posts/time";
import type { Post } from "@/lib/posts/types";

export function Calendar({ month, posts, now }: { month: ReturnType<typeof monthInfo>; posts: Post[]; now: Date }) {
  const byDay = Map.groupBy(posts, (p) => utcToLocal(p.scheduledAt).date);
  return (
    <div className="month">
      {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((d) => <div key={d} className="dow">{d}</div>)}
      {month.days.map((day, i) =>
        day ? (
          <div key={day} className={day === month.today ? "today" : undefined}>
            <span className="daynum">{Number(day.slice(8))}</span>
            {byDay.get(day)?.map((p) => {
              const s = daySummary(p, now);
              return (
                <a key={p.id} href={`#post-${p.id}`} className={s.late ? "chip late" : "chip"}>
                  <b>{utcToLocal(p.scheduledAt).time} {p.title}</b>
                  <span className={s.cls}>{s.text}</span>
                </a>
              );
            })}
          </div>
        ) : <div key={`x${i}`} className="out" />,
      )}
    </div>
  );
}
