"use client";
import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";
import { ActionButton } from "./ActionButton";

type Props = { username?: string; renewed?: string | null; problem?: string };

export function ConnectInstagram({ username, renewed, problem }: Props) {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [swap, setSwap] = useState(false);
  async function connect(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await api("POST", "/api/settings/instagram", { token });
    setBusy(false);
    setError(r.ok ? "" : r.error);
    if (!r.ok) return;
    setToken("");
    setSwap(false);
    router.refresh();
  }
  return (
    <>
      {username && (
        <div>
          <p className="state row">{!problem && <Check size={18} strokeWidth={3} color="var(--good)" aria-hidden />}{problem ? "Conta com problema" : "Conectado"}: @{username}</p>
          {problem ? <p className="bad" role="alert">{problem}</p> : <p className="dim">Acesso renovado em {renewed}. O painel renova sozinho.</p>}
        </div>
      )}
      {(!username || problem || swap) && (
        <form onSubmit={connect}>
          <label htmlFor="token">Token de acesso</label>
          <input id="token" type="password" autoComplete="off" spellCheck={false} value={token} onChange={(e) => setToken(e.target.value)} aria-invalid={!!error} aria-describedby="token-info" />
          <p id="token-info" className="small dim">Gerado no painel de desenvolvedores da Meta. Ele fica cifrado e não aparece de novo aqui.</p>
          {error && <p role="alert" className="bad">{error}</p>}
          <button className="btn go" disabled={busy || !token}>{busy ? "Conferindo..." : "Conectar"}</button>
        </form>
      )}
      {username && (
        <div className="row">{!problem && !swap && <button type="button" className="btn" onClick={() => setSwap(true)}>Trocar token</button>}<ActionButton method="DELETE" url="/api/settings/instagram" className="btn del" confirm="Desconectar o Instagram? Os Reels agendados vão falhar até você conectar de novo.">Desconectar</ActionButton></div>
      )}
    </>
  );
}
