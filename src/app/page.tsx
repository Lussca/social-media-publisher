import Link from "next/link";
import { Calendar } from "@/components/Calendar";
import { PostCard } from "@/components/PostCard";
import { isLate, monthInfo } from "@/lib/calendar";
import { getDb } from "@/lib/db";
import { listPosts } from "@/lib/posts/repo";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ m?: string | string[] }> }) {
  const now = new Date();
  const { m } = await searchParams;
  const month = monthInfo(typeof m === "string" ? m : undefined, now);
  const db = await getDb();
  const posts = await listPosts(db, month.from, month.to);
  const late = (await listPosts(db, "2000", now.toISOString()))
    .filter((p) => p.targets.some((t) => isLate(p, t, now)) && !posts.some((x) => x.id === p.id));
  return (
    <main className="shell">
      <div className="top">
        <span className="brand">Painel DelukhaTCG</span>
        <Link className="btn primary" href="/posts/new">Nova postagem</Link>
      </div>
      {late.length > 0 && (
        <section className="stack">
          <h2>Atrasadas de outros meses</h2>
          {late.map((p) => <PostCard key={p.id} post={p} now={now} />)}
        </section>
      )}
      <div className="top">
        <h1>{month.name}</h1>
        <nav className="row" aria-label="Mudar mês">
          <Link className="btn" href={`/?m=${month.prev}`}>Anterior</Link>
          <Link className="btn" href="/">Hoje</Link>
          <Link className="btn" href={`/?m=${month.next}`}>Próximo</Link>
        </nav>
      </div>
      <Calendar month={month} posts={posts} now={now} />
      <section className="stack">
        {posts.length ? posts.map((p) => <PostCard key={p.id} post={p} now={now} />)
          : <p className="muted">Nenhuma postagem neste mês. Comece por &quot;Nova postagem&quot;.</p>}
      </section>
    </main>
  );
}
