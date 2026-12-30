import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { ConnectInstagram } from "@/components/ConnectInstagram";
import { schedulerStopped } from "@/lib/calendar";
import { lastTick } from "@/lib/cleanup";
import { getDb } from "@/lib/db";
import { canStoreToken, getConnection } from "@/lib/instagram/token";
import { formatDay, utcToLocal } from "@/lib/posts/time";

export const dynamic = "force-dynamic";

export default async function Settings() {
  const db = await getDb();
  const [c, tick] = await Promise.all([getConnection(db), lastTick(db)]);
  const local = process.env.PANEL_LOCAL === "1" && !canStoreToken();
  const stopped = schedulerStopped(tick, new Date());
  return (
    <div className="compose">
      <div className="bar">
        <Link className="btn icon" href="/" aria-label="Voltar ao calendário"><ArrowLeft aria-hidden /></Link>
        <h1>Ajustes</h1>
      </div>
      <main className="cols">
        <section className="card settings">
          <h2>Instagram</h2>
          {local
            ? <p>A conexão é feita no painel da internet, porque é ele que publica no horário. Neste computador, os Reels não são publicados.</p>
            : <ConnectInstagram username={c?.username} renewed={c && formatDay(c.refreshedAt)} problem={c?.problem} />}
          {!local && (
            <div>
              <h2>Agendador</h2>
              <p className={stopped ? "bad" : undefined}>
                {tick ? `Última chamada: ${formatDay(tick)} às ${utcToLocal(tick).time}.` : "Ainda não chamou o painel."}
                {stopped ? " Confira a tarefa no cron-job.org." : " Funcionando."}
              </p>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
