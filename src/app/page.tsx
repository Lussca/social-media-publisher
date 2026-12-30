import { Board } from "@/components/Board";
import { monthInfo, pendingQueue } from "@/lib/calendar";
import { getDb } from "@/lib/db";
import { listPosts } from "@/lib/posts/repo";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ m?: string | string[] }> }) {
  const now = new Date();
  const { m } = await searchParams;
  const month = monthInfo(typeof m === "string" ? m : undefined, now);
  const all = await listPosts(await getDb(), "2000", "2100");
  const posts = all.filter((p) => p.scheduledAt >= month.from && p.scheduledAt < month.to);
  return <Board month={month} posts={posts} queue={pendingQueue(all)} nowIso={now.toISOString()} canLeave={process.env.PANEL_LOCAL !== "1"} />;
}
