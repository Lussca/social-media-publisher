"use client";
import { ChevronLeft, ChevronRight, Plus, Settings } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { monthInfo } from "@/lib/calendar";
import { utcToLocal } from "@/lib/posts/time";
import type { Post } from "@/lib/posts/types";
import { PostDetail } from "./PostDetail";
import { PostTile } from "./PostTile";

const WEEK = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
type Props = { month: ReturnType<typeof monthInfo>; posts: Post[]; queue: Post[]; nowIso: string; canLeave: boolean; notice: string | null };

export function Board({ month, posts, queue, nowIso, canLeave, notice }: Props) {
  const now = new Date(nowIso);
  const [id, setId] = useState<string | null>(null);
  const open = [...posts, ...queue].find((p) => p.id === id);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setId(null);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open]);
  const router = useRouter();
  const moving = posts.some((p) => p.targets.some((t) => t.status === "processing" || t.status === "publishing"
    || (t.status === "scheduled" && Date.parse(p.scheduledAt) < now.getTime() + 60_000)));
  // A tela se atualiza sozinha: mais rápido enquanto um Reel está saindo, e nunca com a aba escondida.
  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden) router.refresh(); }, moving ? 20_000 : 60_000);
    return () => clearInterval(timer);
  }, [moving, router]);
  const pick = (p: Post) => () => setId(p.id === id ? null : p.id);

  return (
    <main className="board">
      <div className="bar">
        <span className="brand">Painel DelukhaTCG</span>
        <h1>{month.name}</h1>
        <nav className="row" aria-label="Mudar mês">
          <Link className="btn icon" href={`/?m=${month.prev}`} aria-label="Mês anterior"><ChevronLeft aria-hidden /></Link>
          <Link className="btn" href="/">Hoje</Link>
          <Link className="btn icon" href={`/?m=${month.next}`} aria-label="Próximo mês"><ChevronRight aria-hidden /></Link>
        </nav>
        <Link className="btn icon quiet settings-link" href="/settings" aria-label="Ajustes"><Settings aria-hidden /></Link>
        {canLeave && <form action="/api/auth/logout" method="post"><button className="btn quiet">Sair</button></form>}
        <Link className="btn go" href="/posts/new"><Plus size={20} aria-hidden />Nova postagem</Link>
      </div>

      <section className={open ? "side open" : "side"} style={{ gridColumn: 2, gridRow: 2 }}>
        {open ? <PostDetail key={open.id} post={open} now={now} onClose={() => setId(null)} /> : (
          <div className="queue">
            <h2>Esperando você</h2>
            {notice && <p className="notice">{notice} <Link href="/settings">Abrir Ajustes</Link></p>}
            {queue.length ? (
              <ul>
                <AnimatePresence initial={false}>
                  {queue.map((p) => (
                    <motion.li key={p.id} layout exit={{ opacity: 0, x: 40 }} transition={{ duration: 0.2 }}>
                      <PostTile post={p} now={now} selected={false} onSelect={pick(p)} withDay />
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            ) : (
              <div className="empty">
                <p>Nada pendente. O que você agendar para YouTube e TikTok aparece aqui até ser publicado.</p>
                <Link className="btn" href="/posts/new">Criar postagem</Link>
              </div>
            )}
          </div>
        )}
      </section>

      <section className="table" aria-label={`Calendário de ${month.name}`} style={{ gridColumn: 1, gridRow: 2 }}>
        <div className="week" aria-hidden>{WEEK.map((d) => <span key={d}>{d}</span>)}</div>
        <motion.div key={month.ym} className="grid" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }}>
          {month.days.map((day, i) => {
            if (!day) return <div key={`x${i}`} className="slot off" />;
            const mine = posts.filter((p) => utcToLocal(p.scheduledAt).date === day);
            const past = day < month.today;
            const label = <><span><span className="dayname">{WEEK[i % 7]} </span>{Number(day.slice(8))}</span></>;
            return (
              <div key={day} className={`slot ${past ? "past" : ""} ${day === month.today ? "today" : ""} ${mine.length ? "" : "none"}`}>
                {past ? <span className="day">{label}</span>
                  : <Link className="day" href={`/posts/new?d=${day}`} aria-label={`Nova postagem no dia ${Number(day.slice(8))}`}>{label}<Plus size={18} aria-hidden /></Link>}
                {mine.map((p) => <PostTile key={p.id} post={p} now={now} selected={p.id === id} onSelect={pick(p)} />)}
              </div>
            );
          })}
        </motion.div>
      </section>
    </main>
  );
}
