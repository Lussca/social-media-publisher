import { Board } from "@/components/Board";
import { monthInfo, pendingQueue, schedulerStopped } from "@/lib/calendar";
import { lastTick } from "@/lib/cleanup";
import { getDb } from "@/lib/db";
import { getConnection } from "@/lib/instagram/token";
import { listPosts } from "@/lib/posts/repo";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ m?: string | string[] }> }) {
  const now = new Date();
  const { m } = await searchParams;
  const month = monthInfo(typeof m === "string" ? m : undefined, now);
  const db = await getDb();
  const [all, instagram, tick] = await Promise.all([listPosts(db, "2000", "2100"), getConnection(db), lastTick(db)]);
  const waiting = all.some((p) => p.targets.some((t) => t.network === "instagram" && t.status === "scheduled"));
  const notice = instagram?.problem ?? (waiting && !instagram ? "Há Reels agendados, mas o Instagram não está conectado."
    : waiting && schedulerStopped(tick, now) ? "O agendador parou de chamar o painel. Os Reels agendados não vão sair sozinhos." : null);
  const posts = all.filter((p) => p.scheduledAt >= month.from && p.scheduledAt < month.to);
  return <Board month={month} posts={posts} queue={pendingQueue(all, now)} nowIso={now.toISOString()} notice={notice} canLeave={process.env.PANEL_LOCAL !== "1"} />;
}
