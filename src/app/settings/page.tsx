import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { ConnectInstagram } from "@/components/ConnectInstagram";
import { getDb } from "@/lib/db";
import { canStoreToken, getConnection } from "@/lib/instagram/token";
import { formatDay } from "@/lib/posts/time";

export const dynamic = "force-dynamic";

export default async function Settings() {
  const c = await getConnection(await getDb());
  return (
    <div className="compose">
      <div className="bar">
        <Link className="btn icon" href="/" aria-label="Voltar ao calendário"><ArrowLeft aria-hidden /></Link>
        <h1>Ajustes</h1>
      </div>
      <main className="cols">
        <section className="card settings">
          <h2>Instagram</h2>
          {process.env.PANEL_LOCAL === "1" && !canStoreToken()
            ? <p>A conexão é feita no painel da internet, porque é ele que publica no horário. Neste computador, os Reels não são publicados.</p>
            : <ConnectInstagram username={c?.username} renewed={c && formatDay(c.refreshedAt)} problem={c?.problem} />}
        </section>
      </main>
    </div>
  );
}
